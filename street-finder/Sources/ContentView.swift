import SwiftUI
import UIKit
import LocalAuthentication

struct ContentView: View {
    @StateObject private var camera = CameraModel()
    @Environment(\.scenePhase) private var phase
    @State private var dark = false
    @State private var blink = false
    @State private var showFolder = false
    @State private var savedBrightness: CGFloat = 0.5
    @State private var locked = true
    @State private var autoPrompt = true
    @State private var authenticating = false
    @State private var lockMessage = ""
    @State private var cameraStarted = false

    var body: some View {
        ZStack {
            ShutterBackdrop { shoot() }.ignoresSafeArea()
            if dark { darkScreen } else { controls }
            if locked || phase != .active { lockScreen }
        }
        .preferredColorScheme(.dark)
        .statusBarHidden(dark)
        .persistentSystemOverlays(dark ? .hidden : .automatic)
        .onAppear { if phase == .active { unlockIfNeeded() } }
        .onChange(of: phase) { _, newPhase in
            switch newPhase {
            case .active: unlockIfNeeded()
            case .background:
                // Lock again whenever the app leaves the screen.
                locked = true
                autoPrompt = true
                showFolder = false
                exitDark()
            default: exitDark()
            }
        }
        .sheet(isPresented: $showFolder) { GalleryView() }
    }

    // MARK: Normal screen

    private var controls: some View {
        VStack(spacing: 12) {
            CameraPreview(session: camera.session)
                .aspectRatio(3.0 / 4.0, contentMode: .fit)
                .clipShape(RoundedRectangle(cornerRadius: 12))

            Text(camera.status)
                .font(.footnote).foregroundStyle(.secondary)
                .lineLimit(2).frame(maxWidth: .infinity, alignment: .leading)

            Picker("Lens", selection: $camera.lens) {
                ForEach(camera.lenses) { Text($0.rawValue).tag($0) }
            }.pickerStyle(.segmented)

            Picker("Format", selection: $camera.format) {
                ForEach(camera.formats) { Text($0.rawValue).tag($0) }
            }.pickerStyle(.segmented)

            HStack {
                Picker("Size", selection: $camera.size) {
                    ForEach(camera.sizes) { Text($0.label).tag(Optional($0)) }
                }.pickerStyle(.menu)
                if !camera.format.isRAW {
                    Slider(value: $camera.quality, in: 0.5...1.0)
                    Text("\(Int(camera.quality * 100))%").monospacedDigit().frame(width: 44)
                } else {
                    Spacer()
                }
            }

            HStack {
                Button { showFolder = true } label: {
                    Label("Folder", systemImage: "lock.rectangle.stack")
                }
                .frame(maxWidth: .infinity)

                Button(action: shoot) {
                    Circle().stroke(.white, lineWidth: 4).frame(width: 72, height: 72)
                        .overlay(Circle().fill(.white).padding(8))
                }
                .accessibilityLabel("Capture")

                Button(action: enterDark) {
                    Label("Black", systemImage: "moon.fill")
                }
                .frame(maxWidth: .infinity)
            }
            Spacer(minLength: 0)
        }
        .padding()
    }

    // MARK: Face ID lock

    private var lockScreen: some View {
        VStack(spacing: 16) {
            Image(systemName: "map.fill").font(.system(size: 56))
            Text("Street Finder").font(.title2.bold())
            if locked && phase == .active {
                Button("Unlock with Face ID") { authenticate() }
                    .buttonStyle(.borderedProminent)
                if !lockMessage.isEmpty {
                    Text(lockMessage).font(.footnote).foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                }
            }
        }
        .padding()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(white: 0.08).ignoresSafeArea())
    }

    private func unlockIfNeeded() {
        // Prompt once per return to the app, so a cancelled Face ID prompt doesn't reopen in a loop.
        if locked && autoPrompt {
            autoPrompt = false
            authenticate()
        }
    }

    private func authenticate() {
        guard !authenticating else { return }
        let context = LAContext()
        context.localizedFallbackTitle = "Use Passcode"
        var error: NSError?
        // Face ID, falling back to the phone passcode if Face ID fails, like Apple's own apps.
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else {
            lockMessage = "Set a passcode and Face ID in Settings to use Street Finder."
            return
        }
        authenticating = true
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Unlock your photos") { ok, _ in
            DispatchQueue.main.async {
                authenticating = false
                if ok {
                    locked = false
                    lockMessage = ""
                    if !cameraStarted { cameraStarted = true; camera.start() }
                } else {
                    lockMessage = "Locked."
                }
            }
        }
    }

    // MARK: Black screen

    private var darkScreen: some View {
        Color.black
            .ignoresSafeArea()
            .overlay(alignment: .bottom) {
                Circle().fill(Color(white: 0.25)).frame(width: 6, height: 6)
                    .opacity(blink ? 1 : 0).padding(.bottom, 40)
            }
            .contentShape(Rectangle())
            .gesture(
                LongPressGesture(minimumDuration: 1.5).onEnded { _ in exitDark() }
                    .exclusively(before: TapGesture().onEnded { shoot() })
            )
    }

    private var screen: UIScreen? {
        (UIApplication.shared.connectedScenes.first as? UIWindowScene)?.screen
    }

    private func enterDark() {
        if let screen {
            savedBrightness = screen.brightness
            screen.brightness = 0
        }
        // Without this, auto-lock would turn the screen off for real, and iOS stops the camera when that happens.
        UIApplication.shared.isIdleTimerDisabled = true
        dark = true
    }

    private func exitDark() {
        guard dark else { return }
        screen?.brightness = savedBrightness
        UIApplication.shared.isIdleTimerDisabled = false
        dark = false
    }

    private func shoot() {
        guard !locked, phase == .active else { return }
        camera.capture { ok in
            if ok {
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                if dark {
                    blink = true
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { blink = false }
                }
            } else {
                UINotificationFeedbackGenerator().notificationOccurred(.error)
            }
        }
    }
}
