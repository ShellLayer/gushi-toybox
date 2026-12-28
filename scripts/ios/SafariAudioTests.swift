import XCTest

final class SafariAudioTests: XCTestCase {
    struct Target: Decodable { let x, y, width, height: CGFloat }
    struct Cue: Decodable { let message: String; let point: Target? }

    private func cue(_ step: Int) -> Cue? {
        let nonce = Date().timeIntervalSince1970
        let url = URL(string: "http://127.0.0.1:4173/qa-step?want=\(step)&t=\(nonce)")!
        guard let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Cue.self, from: data)
    }

    private func waitFor(_ message: String, step: Int) throws -> Cue {
        let end = Date().addingTimeInterval(65)
        while Date() < end {
            if let value = cue(step) {
                if value.message == message { return value }
                if value.message.hasPrefix("FAIL:") { throw failure(value.message) }
            }
            Thread.sleep(forTimeInterval: 0.15)
        }
        throw failure("Timed out waiting for \(message)")
    }

    private func failure(_ message: String) -> NSError {
        NSError(domain: "Safari audio", code: 1, userInfo: [NSLocalizedDescriptionKey: message])
    }

    @MainActor private func tap(_ label: String, number: Int, in safari: XCUIApplication) throws {
        let expected = "Audio test step \(number)"
        let state = try waitFor(expected, step: number)
        let point = try XCTUnwrap(state.point)
        let web = safari.webViews.firstMatch
        let button = safari.webViews.buttons[label].firstMatch
        if number == 1 || number == 11 || number == 21 || number == 31 {
            print("Safari before first touch:", safari.debugDescription.prefix(10000))
            for name in ["Continue", "Start Using Safari", "Not Now", "Done"] {
                let prompt = safari.buttons[name].firstMatch
                if prompt.exists && prompt.isHittable { prompt.tap() }
            }
        }
        for method in 0..<3 {
            if method == 0 && button.exists && button.isHittable {
                print("Tapping accessibility button", number, button.frame)
                button.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
            } else {
                let window = safari.frame
                let rect = web.exists ? web.frame : window
                let scale = rect.width / point.width
                let x = rect.minX + point.x * scale
                let heading = safari.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@", expected)).firstMatch
                guard heading.exists else { throw failure("Cannot locate the Safari viewport") }
                let y = heading.frame.minY + point.y * scale
                print("Tapping Safari coordinates", number, x, y, "web", rect, "window", window)
                let origin = safari.coordinate(withNormalizedOffset: .zero)
                origin.withOffset(CGVector(dx: x - window.minX, dy: y - window.minY)).tap()
            }
            let end = Date().addingTimeInterval(2.5)
            while Date() < end {
                if let value = cue(number), value.message != expected {
                    if value.message.hasPrefix("FAIL:") { throw failure(value.message) }
                    return
                }
                Thread.sleep(forTimeInterval: 0.15)
            }
        }
        throw failure("No touch received for \(label). \(safari.debugDescription)")
    }
    @MainActor func testLocalRecording() throws {
        continueAfterFailure = false
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.open(try XCTUnwrap(URL(string: "http://127.0.0.1:4173/ios-test.html?view=library&grade=3&entry=3%2F%E4%B8%8A%2F%E8%83%8C%E8%AF%B5%E7%AF%87%E6%AE%B5%2F%E7%A7%8B%E5%A4%A9%E7%9A%84%E9%9B%A8")))

        try tap("只听要背的段落", number: 1, in: safari)
        _ = try waitFor("PASS", step: 2)
    }

    @MainActor func testGardenRhythm() throws {
        continueAfterFailure = false
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.open(try XCTUnwrap(URL(string: "http://127.0.0.1:4173/ios-test.html?view=garden")))
        try tap("听全诗", number: 21, in: safari)
        try tap("霜叶画印", number: 22, in: safari)
        try tap("听全诗", number: 23, in: safari)
        try tap("听《江南》", number: 24, in: safari)
        try tap("听备用朗读", number: 25, in: safari)
        try tap("逐句跟读", number: 26, in: safari)
        try tap("下一句", number: 27, in: safari)
        _ = try waitFor("PASS", step: 28)
    }

    @MainActor func testPlayTogether() throws {
        continueAfterFailure = false
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.open(try XCTUnwrap(URL(string: "http://127.0.0.1:4173/ios-test.html?activity=play")))
        let labels = ["诗境探索", "找一找大白鹅", "返回", "亲子小剧场", "我演大白鹅", "演好啦", "换角色",
                      "返回", "自由贴画", "贴上大白鹅", "下一首", "贴上小红鲤", "收起贴纸", "撤销",
                      "返回", "听示范", "听诗名和作者"]
        for (index, label) in labels.enumerated() {
            try tap(label, number: 31 + index, in: safari)
        }
        _ = try waitFor("PASS", step: 31 + labels.count)
    }

    @MainActor func testSpokenQuiz() throws {
        continueAfterFailure = false
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.open(try XCTUnwrap(URL(string: "http://127.0.0.1:4173/ios-test.html?poem=shanxing")))
        try tap("沿着石径向山上走", number: 11, in: safari)
        _ = try waitFor("PASS", step: 12)
    }
}
