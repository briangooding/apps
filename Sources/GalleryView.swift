import SwiftUI
import ImageIO

struct GalleryView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var urls: [URL] = []
    @State private var selected: Set<URL> = []
    @State private var confirmDelete = false
    private let columns = Array(repeating: GridItem(.flexible(), spacing: 3), count: 3)

    var body: some View {
        NavigationStack {
            ScrollView {
                if urls.isEmpty {
                    Text("No photos yet.").foregroundStyle(.secondary).padding(.top, 60)
                }
                LazyVGrid(columns: columns, spacing: 3) {
                    ForEach(urls, id: \.self) { url in
                        Thumbnail(url: url)
                            .overlay {
                                if selected.contains(url) {
                                    Rectangle().stroke(Color.accentColor, lineWidth: 4)
                                }
                            }
                            .overlay(alignment: .bottomLeading) {
                                Text(url.pathExtension.uppercased())
                                    .font(.caption2.bold()).padding(3)
                                    .background(.black.opacity(0.6))
                            }
                            .onTapGesture {
                                if selected.contains(url) { selected.remove(url) } else { selected.insert(url) }
                            }
                    }
                }
            }
            .navigationTitle("Private folder (\(urls.count))")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Done") { dismiss() }
                }
                ToolbarItemGroup(placement: .bottomBar) {
                    ShareLink(items: Array(selected)) {
                        Label("Export", systemImage: "square.and.arrow.up")
                    }
                    .disabled(selected.isEmpty)
                    Spacer()
                    Button(role: .destructive) { confirmDelete = true } label: {
                        Label("Delete", systemImage: "trash")
                    }
                    .disabled(selected.isEmpty)
                }
            }
            .confirmationDialog("Permanently delete \(selected.count) photo(s)? This can't be undone.",
                                isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete", role: .destructive) {
                    for url in selected { try? FileManager.default.removeItem(at: url) }
                    selected.removeAll()
                    urls = PhotoStore.all()
                }
            }
            .onAppear { urls = PhotoStore.all() }
        }
    }
}

struct Thumbnail: View {
    let url: URL
    @State private var image: CGImage?

    var body: some View {
        Color(white: 0.15)
            .aspectRatio(1, contentMode: .fit)
            .overlay {
                if let image {
                    Image(decorative: image, scale: 1).resizable().scaledToFill()
                }
            }
            .clipped()
            .task(id: url) { image = await Self.load(url) }
    }

    /// Uses the small preview embedded in DNG/HEIC/JPEG files, so a 48 MP RAW doesn't get fully decoded.
    static func load(_ url: URL) async -> CGImage? {
        await Task.detached(priority: .utility) { () -> CGImage? in
            guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
            let options: [CFString: Any] = [
                kCGImageSourceCreateThumbnailFromImageIfAbsent: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceThumbnailMaxPixelSize: 300,
            ]
            return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
        }.value
    }
}
