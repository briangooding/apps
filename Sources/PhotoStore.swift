import Foundation

/// Photos live in the app's own Documents/Photos folder, never the Photos library.
/// Files are written with complete data protection, so iOS keeps them encrypted while the phone is locked.
enum PhotoStore {
    static var folder: URL {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let dir = docs.appendingPathComponent("Photos", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    static func save(_ data: Data, ext: String) throws -> URL {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyyMMdd-HHmmss-SSS"
        let url = folder.appendingPathComponent("DR-\(f.string(from: Date())).\(ext)")
        try data.write(to: url, options: [.atomic, .completeFileProtection])
        return url
    }

    static func all() -> [URL] {
        let urls = (try? FileManager.default.contentsOfDirectory(
            at: folder, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles])) ?? []
        return urls.sorted { $0.lastPathComponent > $1.lastPathComponent } // newest first
    }
}
