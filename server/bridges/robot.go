package main

import (
    "bufio"
    "fmt"
    "os"
    "runtime"
    "strconv"
    "strings"
    "sync"
)

type cityRobot struct{}
var robot = cityRobot{}
var cityInput = bufio.NewReader(os.Stdin)
var citySequence int
var cityLock sync.Mutex

func cityCall(method, direction string) string {
    cityLock.Lock()
    defer cityLock.Unlock()
    _, _, line, _ := runtime.Caller(2)
    if method == "move" && direction != "east" && direction != "west" && direction != "north" && direction != "south" {
        panic("Direção desconhecida. Use east, west, north ou south.")
    }
    citySequence++
    fmt.Fprintf(os.Stderr, "\n%s|%d|%d|%s|%s\n", os.Getenv("CIDADE_RPC"), citySequence, line, method, direction)
    reply, err := cityInput.ReadString('\n')
    if err != nil { panic("Execução interrompida.") }
    reply = strings.TrimSuffix(strings.TrimSuffix(reply, "\n"), "\r")
    if strings.HasPrefix(reply, "ERR\t") { panic(reply[4:]) }
    return reply[3:]
}
func (cityRobot) Move(direction string) { cityCall("move", direction) }
func (cityRobot) Collect() { cityCall("collect", "") }
func (cityRobot) Recharge() { cityCall("recharge", "") }
func (cityRobot) Deposit() { cityCall("deposit", "") }
func (cityRobot) Repair() { cityCall("repair", "") }
func (cityRobot) Inspect() string { return cityCall("inspect", "") }
func (cityRobot) Battery() int { n, _ := strconv.Atoi(cityCall("battery", "")); return n }
func (cityRobot) Inventory() int { n, _ := strconv.Atoi(cityCall("inventory", "")); return n }
func (cityRobot) Position() [2]int {
    values := strings.Split(cityCall("position", ""), ",")
    x, _ := strconv.Atoi(values[0]); z, _ := strconv.Atoi(values[1])
    return [2]int{x, z}
}
