import XCTest

final class SafariAudioTests: XCTestCase {
    @MainActor private func waitForCue(_ text: String, in safari: XCUIApplication) -> Bool {
        let element = safari.webViews.descendants(matching: .any).matching(
            NSPredicate(format: "label == %@ OR value == %@", text, text)).firstMatch
        let endpoint = URL(string: "http://127.0.0.1:4173/qa-step")!
        let until = Date().addingTimeInterval(52)
        while Date() < until {
            if element.exists { return true }
            if text == "Audio test step 1" {
                for name in ["Continue", "Start Using Safari", "Not Now", "Done"] {
                    let welcome = safari.buttons[name].firstMatch
                    if welcome.exists && welcome.isHittable { welcome.tap() }
                }
            }
            if let state = try? String(contentsOf: endpoint, encoding: .utf8) {
                if state == text || (text == "Audio test passed" && state == "PASS") { return true }
                if state.hasPrefix("FAIL:") { return false }
            }
            Thread.sleep(forTimeInterval: 0.25)
        }
        return false
    }
    @MainActor func testLocalRecording() throws {
        continueAfterFailure = false
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        safari.open(try XCTUnwrap(URL(string: "http://127.0.0.1:4173/ios-test.html?view=library&grade=3&entry=3%2F%E4%B8%8A%2F%E8%83%8C%E8%AF%B5%E7%AF%87%E6%AE%B5%2F%E7%A7%8B%E5%A4%A9%E7%9A%84%E9%9B%A8")))

        let labels = ["听本机配音", "暂停朗读", "继续听", "保存段落范围", "只听要背的段落", "只听要背的段落"]
        for (index, label) in labels.enumerated() {
            XCTAssertTrue(waitForCue("Audio test step \(index + 1)", in: safari), safari.debugDescription)
            let button = safari.webViews.buttons[label].firstMatch
            XCTAssertTrue(button.waitForExistence(timeout: 5) && button.isHittable, safari.debugDescription)
            button.tap()
        }
        XCTAssertTrue(waitForCue("Audio test passed", in: safari), safari.debugDescription)
    }
}
