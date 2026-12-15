import AVFoundation
import UIKit

enum CaptureFormat: String, CaseIterable, Identifiable {
    case proRAW = "ProRAW", bayerRAW = "RAW", heif = "HEIF", jpeg = "JPEG"
    var id: String { rawValue }
    var isRAW: Bool { self == .proRAW || self == .bayerRAW }
    var fileExtension: String {
        switch self {
        case .proRAW, .bayerRAW: return "dng"
        case .heif: return "heic"
        case .jpeg: return "jpg"
        }
    }
}

enum Lens: String, CaseIterable, Identifiable {
    case ultraWide = "0.5×", wide = "1×", telephoto = "Tele"
    var id: String { rawValue }
    var deviceType: AVCaptureDevice.DeviceType {
        switch self {
        case .ultraWide: return .builtInUltraWideCamera
        case .wide: return .builtInWideAngleCamera
        case .telephoto: return .builtInTelephotoCamera
        }
    }
}

struct PhotoSize: Hashable, Identifiable {
    let width: Int32
    let height: Int32
    var id: String { "\(width)x\(height)" }
    var megapixels: Int { Int((Double(width) * Double(height) / 1_000_000).rounded()) }
    var label: String { "\(megapixels) MP" }
    var dimensions: CMVideoDimensions { CMVideoDimensions(width: width, height: height) }
}

final class CameraModel: NSObject, ObservableObject, AVCapturePhotoCaptureDelegate {
    let session = AVCaptureSession()
    private let output = AVCapturePhotoOutput()
    private let queue = DispatchQueue(label: "streetfinder.camera")
    private var input: AVCaptureDeviceInput?
    private var rotation: AVCaptureDevice.RotationCoordinator?
    private var pending: [Int64: (ext: String, done: (Bool) -> Void)] = [:]
    private var configured = false

    @Published var lens: Lens = .wide { didSet { if oldValue != lens { reconfigure() } } }
    @Published var format: CaptureFormat = .proRAW { didSet { if oldValue != format { reconfigure() } } }
    @Published var size: PhotoSize?
    @Published var quality: Double = 0.9
    @Published private(set) var lenses: [Lens] = []
    @Published private(set) var formats: [CaptureFormat] = []
    @Published private(set) var sizes: [PhotoSize] = []
    @Published var status = "Starting camera…"

    // MARK: Setup

    func start() {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            configure()
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { ok in
                DispatchQueue.main.async { ok ? self.configure() : self.denied() }
            }
        default:
            denied()
        }
    }

    private func denied() {
        status = "Camera access is off. Turn it on in Settings › Street Finder."
    }

    private func configure() {
        if configured {
            queue.async { if !self.session.isRunning { self.session.startRunning() } }
            return
        }
        lenses = Lens.allCases.filter {
            AVCaptureDevice.default($0.deviceType, for: .video, position: .back) != nil
        }
        if !lenses.contains(lens), let first = lenses.first { lens = first }
        queue.async {
            self.session.beginConfiguration()
            self.session.sessionPreset = .photo
            if self.session.canAddOutput(self.output) { self.session.addOutput(self.output) }
            self.session.commitConfiguration()
        }
        configured = true
        reconfigure()
        queue.async { self.session.startRunning() }
    }

    private func reconfigure() {
        guard configured else { return }
        let lens = self.lens, format = self.format, wanted = self.size
        queue.async { self.apply(lens: lens, format: format, wanted: wanted) }
    }

    /// Runs on `queue`. Swaps the lens if needed, then works out which formats and sizes it supports.
    private func apply(lens: Lens, format: CaptureFormat, wanted: PhotoSize?) {
        if input?.device.deviceType != lens.deviceType {
            guard let device = AVCaptureDevice.default(lens.deviceType, for: .video, position: .back),
                  let newInput = try? AVCaptureDeviceInput(device: device) else {
                post("That lens isn't available.")
                return
            }
            session.beginConfiguration()
            if let old = input { session.removeInput(old) }
            if session.canAddInput(newInput) {
                session.addInput(newInput)
                input = newInput
                rotation = AVCaptureDevice.RotationCoordinator(device: device, previewLayer: nil)
            } else if let old = input {
                session.addInput(old)
            }
            session.commitConfiguration()
        }
        guard let device = input?.device else { post("No camera found."); return }

        session.beginConfiguration()
        // Bayer RAW formats only show up while ProRAW is switched off, so check with it off first.
        if output.isAppleProRAWSupported { output.isAppleProRAWEnabled = false }
        let bayerOK = output.availableRawPhotoPixelFormatTypes.contains { AVCapturePhotoOutput.isBayerRAWPixelFormat($0) }
        var formats: [CaptureFormat] = []
        if output.isAppleProRAWSupported { formats.append(.proRAW) }
        if bayerOK { formats.append(.bayerRAW) }
        if output.availablePhotoCodecTypes.contains(.hevc) { formats.append(.heif) }
        formats.append(.jpeg)
        let useFormat = formats.contains(format) ? format : formats[0]
        if useFormat == .proRAW { output.isAppleProRAWEnabled = true }

        var sizes = Array(Set(device.activeFormat.supportedMaxPhotoDimensions.map {
            PhotoSize(width: $0.width, height: $0.height)
        })).sorted { $0.width * $0.height < $1.width * $1.height }
        if let largest = sizes.last { output.maxPhotoDimensions = largest.dimensions }
        output.maxPhotoQualityPrioritization = .quality
        session.commitConfiguration()

        // Plain Bayer RAW comes straight off the sensor at 12 MP; larger sizes need Apple's processing (ProRAW).
        if useFormat == .bayerRAW {
            let capped = sizes.filter { $0.megapixels <= 13 }
            if !capped.isEmpty { sizes = capped }
        }
        let chosen = sizes.first(where: { $0 == wanted }) ?? sizes.last

        DispatchQueue.main.async {
            self.formats = formats
            self.sizes = sizes
            self.size = chosen
            if self.format != useFormat { self.format = useFormat }
            self.status = "\(lens.rawValue) · \(useFormat.rawValue) · \(chosen?.label ?? "")"
        }
    }

    private func post(_ message: String) {
        DispatchQueue.main.async { self.status = message }
    }

    // MARK: Capture

    func capture(_ done: @escaping (Bool) -> Void = { _ in }) {
        let format = self.format, size = self.size, quality = self.quality
        queue.async {
            guard self.session.isRunning, self.input != nil else {
                self.finish(false, "Camera isn't running.", done); return
            }
            let settings: AVCapturePhotoSettings
            switch format {
            case .proRAW, .bayerRAW:
                let match: (OSType) -> Bool = format == .proRAW
                    ? { AVCapturePhotoOutput.isAppleProRAWPixelFormat($0) }
                    : { AVCapturePhotoOutput.isBayerRAWPixelFormat($0) }
                guard let raw = self.output.availableRawPhotoPixelFormatTypes.first(where: match) else {
                    self.finish(false, "\(format.rawValue) isn't available on this lens.", done); return
                }
                settings = AVCapturePhotoSettings(rawPixelFormatType: raw)
            case .heif:
                settings = AVCapturePhotoSettings(format: [
                    AVVideoCodecKey: AVVideoCodecType.hevc,
                    AVVideoCompressionPropertiesKey: [AVVideoQualityKey: quality]])
            case .jpeg:
                settings = AVCapturePhotoSettings(format: [
                    AVVideoCodecKey: AVVideoCodecType.jpeg,
                    AVVideoCompressionPropertiesKey: [AVVideoQualityKey: quality]])
            }
            if let size { settings.maxPhotoDimensions = size.dimensions }
            settings.photoQualityPrioritization = format == .bayerRAW ? .speed : .quality

            // Record the phone's real orientation, so landscape shots taken on the black screen come out upright.
            if let connection = self.output.connection(with: .video),
               let angle = self.rotation?.videoRotationAngleForHorizonLevelCapture,
               connection.isVideoRotationAngleSupported(angle) {
                connection.videoRotationAngle = angle
            }
            self.pending[settings.uniqueID] = (format.fileExtension, done)
            self.output.capturePhoto(with: settings, delegate: self)
        }
    }

    func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        queue.async {
            guard let entry = self.pending.removeValue(forKey: photo.resolvedSettings.uniqueID) else { return }
            if let error {
                self.finish(false, "Capture failed: \(error.localizedDescription)", entry.done); return
            }
            guard let data = photo.fileDataRepresentation() else {
                self.finish(false, "Capture failed: no image data.", entry.done); return
            }
            do {
                let url = try PhotoStore.save(data, ext: entry.ext)
                let mb = Double(data.count) / 1_048_576
                self.finish(true, String(format: "Saved %@ (%.1f MB)", url.lastPathComponent, mb), entry.done)
            } catch {
                self.finish(false, "Save failed: \(error.localizedDescription)", entry.done)
            }
        }
    }

    func photoOutput(_ output: AVCapturePhotoOutput, didFinishCaptureFor resolvedSettings: AVCaptureResolvedPhotoSettings, error: Error?) {
        queue.async {
            // Only reached when the photo never arrived above.
            guard let entry = self.pending.removeValue(forKey: resolvedSettings.uniqueID) else { return }
            self.finish(false, "Capture failed: \(error?.localizedDescription ?? "unknown error")", entry.done)
        }
    }

    private func finish(_ ok: Bool, _ message: String, _ done: @escaping (Bool) -> Void) {
        DispatchQueue.main.async {
            self.status = message
            done(ok)
        }
    }
}
