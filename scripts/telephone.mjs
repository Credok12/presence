/**
 * Essai avec un vrai téléphone, sur le même Wi-Fi : npm run telephone
 * La caméra demande une adresse https. Ce script crée un certificat local et le place devant l'application.
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { networkInterfaces } from "node:os";
import QRCode from "qrcode";

const PORT = Number(process.env.PORT ?? 3443);
const APP = PORT + 1;
const DIR = "data/https";
const next = "node_modules/next/dist/bin/next";

// Les adresses de Docker et des réseaux virtuels ne sont pas joignables depuis un téléphone.
const ips = Object.entries(networkInterfaces())
  .filter(([name]) => !/^(docker|br-|veth|virbr|tun|tap|tailscale)/.test(name))
  .flatMap(([, list]) => list ?? [])
  .filter((i) => i.family === "IPv4" && !i.internal)
  .map((i) => i.address);
if (!ips.length) {
  console.error("Aucun réseau trouvé. Connectez l'ordinateur au même Wi-Fi que le téléphone.");
  process.exit(1);
}

const names = ["DNS:localhost", "IP:127.0.0.1", ...ips.map((ip) => `IP:${ip}`)].join(",");
if (!existsSync(`${DIR}/noms`) || readFileSync(`${DIR}/noms`, "utf8") !== names) {
  mkdirSync(DIR, { recursive: true, mode: 0o700 });
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "365", "-subj", "/CN=Presence", "-addext", `subjectAltName=${names}`, "-keyout", `${DIR}/cle.pem`, "-out", `${DIR}/certificat.pem`], { stdio: "ignore" });
  writeFileSync(`${DIR}/noms`, names);
}

console.log("Préparation de l'application…");
execFileSync(process.execPath, [next, "build"], { stdio: ["ignore", "ignore", "inherit"] });
const app = spawn(process.execPath, [next, "start", "-H", "127.0.0.1", "-p", String(APP)], { stdio: ["ignore", "ignore", "inherit"] });
const stop = () => { app.kill(); process.exit(); };
process.on("SIGINT", stop).on("SIGTERM", stop);
app.on("exit", (code) => process.exit(code ?? 1));

https
  .createServer({ key: readFileSync(`${DIR}/cle.pem`), cert: readFileSync(`${DIR}/certificat.pem`) }, (req, res) => {
    const to = http.request({ host: "127.0.0.1", port: APP, method: req.method, path: req.url, headers: { ...req.headers, "x-forwarded-proto": "https", "x-forwarded-host": req.headers.host } }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    });
    to.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(to);
  })
  .listen(PORT, "0.0.0.0", async () => {
    const url = `https://${ips[0]}:${PORT}`;
    console.log(await QRCode.toString(url, { type: "terminal", small: true }));
    console.log(`Sur le téléphone (même Wi-Fi), ouvrez : ${ips.map((ip) => `https://${ip}:${PORT}`).join("  ou  ")}`);
    console.log("Le navigateur affiche un avertissement, c'est normal : choisissez « Paramètres avancés », puis « Continuer ».");
    console.log("Ctrl+C pour arrêter.");
  });
