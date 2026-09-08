import Foundation

struct CityRobotError: Error, CustomStringConvertible {
    let description: String
}

final class CityRobot {
    private var sequence = 0
    private let lock = NSLock()
    private func call(_ method: String, _ direction: String = "", line: Int) throws -> String {
        lock.lock()
        defer { lock.unlock() }
        fflush(stdout)
        if method == "move" && !["east", "west", "north", "south"].contains(direction) {
            throw CityRobotError(description: "Linha \(line): Direção desconhecida. Use east, west, north ou south.")
        }
        sequence += 1
        let nonce = ProcessInfo.processInfo.environment["CIDADE_RPC"] ?? ""
        let packet = "\n\(nonce)|\(sequence)|\(line)|\(method)|\(direction)\n"
        FileHandle.standardError.write(Data(packet.utf8))
        guard let reply = readLine() else { throw CityRobotError(description: "Execução interrompida.") }
        if reply.hasPrefix("ERR\t") { throw CityRobotError(description: "Linha \(line): \(reply.dropFirst(4))") }
        return String(reply.dropFirst(3))
    }
    func move(_ direction: String, line: Int = #line) throws { _ = try call("move", direction, line: line) }
    func collect(line: Int = #line) throws { _ = try call("collect", line: line) }
    func recharge(line: Int = #line) throws { _ = try call("recharge", line: line) }
    func deposit(line: Int = #line) throws { _ = try call("deposit", line: line) }
    func repair(line: Int = #line) throws { _ = try call("repair", line: line) }
    func inspect(line: Int = #line) throws -> String { try call("inspect", line: line) }
    func battery(line: Int = #line) throws -> Int { Int(try call("battery", line: line))! }
    func inventory(line: Int = #line) throws -> Int { Int(try call("inventory", line: line))! }
    func position(line: Int = #line) throws -> [Int] { try call("position", line: line).split(separator: ",").map { Int($0)! } }
}
let robot = CityRobot()
