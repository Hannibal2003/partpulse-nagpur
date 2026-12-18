import os from "os";

function isPrivateIpv4(address: string): boolean {
  return (
    address.startsWith("192.168.") ||
    address.startsWith("10.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(address)
  );
}

export function getPublicUrlOverride(): string {
  const envUrl = process.env.PARTPULSE_PUBLIC_URL?.trim();
  return envUrl ? envUrl.replace(/\/+$/, "") : "";
}

export function getLanBaseUrl(portOverride?: string | number): string {
  const publicUrl = getPublicUrlOverride();
  if (publicUrl) {
    return publicUrl;
  }

  const port = String(portOverride ?? process.env.PORT ?? "3000");
  const interfaces = os.networkInterfaces();
  const candidates: string[] = [];

  for (const [ifaceName, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    const lower = ifaceName.toLowerCase();
    // Skip virtual/loopback adapters when choosing a phone-reachable Wi-Fi/Ethernet IP
    if (
      lower.includes("vethernet") ||
      lower.includes("docker") ||
      lower.includes("wsl") ||
      lower.includes("vmware") ||
      lower.includes("virtualbox")
    ) {
      continue;
    }
    for (const addr of addrs) {
      if (addr.family === "IPv4" && !addr.internal) {
        if (isPrivateIpv4(addr.address)) {
          return `http://${addr.address}:${port}`;
        }
        candidates.push(addr.address);
      }
    }
  }

  if (candidates.length > 0) {
    return `http://${candidates[0]}:${port}`;
  }

  return `http://localhost:${port}`;
}
