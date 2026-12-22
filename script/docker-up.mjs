import { spawnSync } from "node:child_process";
import os from "node:os";

function detectPrimaryHostLanIp() {
  const candidates = [];
  for (const [name, entries] of Object.entries(os.networkInterfaces())) {
    if (!entries) continue;
    const lowerName = name.toLowerCase();
    for (const entry of entries) {
      const family = String(entry.family);
      if ((family !== "IPv4" && family !== "4") || entry.internal || !entry.address) {
        continue;
      }
      const addr = entry.address;
      if (addr.startsWith("127.") || addr.startsWith("169.254.")) continue;

      let score = 0;
      if (addr.startsWith("192.168.")) score += 50;
      else if (addr.startsWith("10.")) score += 40;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(addr)) score += 15;
      else score += 10;

      if (/(wi-fi|wifi|wlan|wlp|ethernet|eth|en0|en1|enp|eno|ens)/i.test(lowerName)) {
        score += 25;
      }
      if (
        /(^br-[0-9a-f]+|^veth|^cni|vethernet|wsl|docker|hyper-v|virtual|vbox|vmware|loopback|tailscale|tun|tap)/i.test(
          lowerName
        )
      ) {
        score -= 40;
      }

      if (score > -50) {
        candidates.push({ address: addr, score, name });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address ?? "";
}

const hostLanIp = process.env.HOST_LAN_IP?.trim() || detectPrimaryHostLanIp();
const httpPort = process.env.PORT?.trim() || "5000";
const httpsPort = process.env.HTTPS_PORT?.trim() || "5443";
const extraArgs = process.argv.slice(2);
const composeArgs = extraArgs.length > 0 ? ["compose", "up", ...extraArgs] : ["compose", "up", "--build"];

if (hostLanIp) {
  console.log(`[docker:up] HOST_LAN_IP detectado: ${hostLanIp}`);
  console.log(`[docker:up] HTTP  (rede): http://${hostLanIp}:${httpPort}`);
  console.log(`[docker:up] HTTPS (câmera/celular): https://${hostLanIp}:${httpsPort}`);
} else {
  console.log("[docker:up] Nenhum IP LAN detectado automaticamente; usando configuração padrão.");
}

const result = spawnSync("docker", composeArgs, {
  stdio: "inherit",
  env: {
    ...process.env,
    ...(hostLanIp ? { HOST_LAN_IP: hostLanIp } : {}),
  },
});

process.exit(result.status ?? 1);
