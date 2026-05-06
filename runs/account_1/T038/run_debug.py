
import subprocess
import sys

result = subprocess.run(
    [sys.executable, "debug_in_memory.py"],
    capture_output=True,
    text=True,
    cwd="d:\\workplace\\openclaw-trae\\runs\\account_1\\T038"
)

with open("debug_output.txt", "w", encoding="utf-8") as f:
    f.write("STDOUT:\n")
    f.write(result.stdout)
    f.write("\nSTDERR:\n")
    f.write(result.stderr)

print("Debug output saved to debug_output.txt")
print("Return code:", result.returncode)
