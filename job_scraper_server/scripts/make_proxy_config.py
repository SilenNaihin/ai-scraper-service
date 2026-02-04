import json
import sys
from pathlib import Path
from getpass import getpass

# 1: "local" or "aws"
# 2: Proxy URL
# 3: port range start
# 4: port range end
# 5: Username
if len(sys.argv) != 6:
  print("Must provide exactly 5 arguments: generation mode, URL, port start, port end, and username.")
  exit()

_, generation_mode, url, port_start, port_end, username = sys.argv

if generation_mode not in ["local", "aws"]:
  print(f"Generation mode must be either 'local' or 'aws'. Found {generation_mode}")

password = getpass() if generation_mode == "local" else None

profiles = []

for port in range(int(port_start), int(port_end) + 1):
  base_profile = {
    "url": f"{url}:{port}"
  }

  if generation_mode == "local":
    base_profile["username"] = username
    base_profile["password"] = str(password)

  profiles.append(base_profile)

output_dir = Path("./private_config")
if not output_dir.is_dir():
  output_dir.mkdir()

out_file_path = output_dir / "proxy_config.json"

with open(out_file_path, "w") as out_file:
  json.dump({"profiles": profiles}, out_file)