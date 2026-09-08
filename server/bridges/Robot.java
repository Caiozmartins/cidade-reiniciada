import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

public final class Robot {
    private static final BufferedReader input = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
    private static final String nonce = System.getenv("CIDADE_RPC");
    private static int sequence = 0;

    private static synchronized String call(String method, String direction) throws Exception {
        int line = 1;
        for (StackTraceElement frame : Thread.currentThread().getStackTrace()) {
            if ("Programa.java".equals(frame.getFileName())) { line = frame.getLineNumber(); break; }
        }
        if (method.equals("move") && (direction == null || !java.util.Set.of("east", "west", "north", "south").contains(direction))) {
            throw new IllegalArgumentException("Direção desconhecida. Use east, west, north ou south.");
        }
        System.err.println("\n" + nonce + "|" + (++sequence) + "|" + line + "|" + method + "|" + direction);
        System.err.flush();
        String reply = input.readLine();
        if (reply == null) throw new IllegalStateException("Execução interrompida.");
        if (reply.startsWith("ERR\t")) throw new IllegalStateException(reply.substring(4));
        return reply.substring(3);
    }
    public static void move(String direction) throws Exception { call("move", direction); }
    public static void collect() throws Exception { call("collect", ""); }
    public static void recharge() throws Exception { call("recharge", ""); }
    public static void deposit() throws Exception { call("deposit", ""); }
    public static void repair() throws Exception { call("repair", ""); }
    public static String inspect() throws Exception { return call("inspect", ""); }
    public static int battery() throws Exception { return Integer.parseInt(call("battery", "")); }
    public static int inventory() throws Exception { return Integer.parseInt(call("inventory", "")); }
    public static int[] position() throws Exception {
        String[] values = call("position", "").split(",");
        return new int[]{Integer.parseInt(values[0]), Integer.parseInt(values[1])};
    }
}
