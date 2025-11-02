import { Command } from "commander";
import http from "http";
import fs from "fs/promises";
import path from "path";
import superagent from "superagent";

const program = new Command();

program
  .requiredOption("-h, --host <string>", "адреса сервера (host)")
  .requiredOption("-p, --port <number>", "порт сервера (port)", parseInt)
  .requiredOption("-c, --cache <string>", "шлях до директорії кешу (cache)");

program.parse(process.argv);
const options = program.opts();

const cacheDir = path.resolve(options.cache);
await fs.mkdir(cacheDir, { recursive: true });
console.log(`Кеш-директорія готова: ${cacheDir}`);

function getImagePath(code) {
  return path.join(cacheDir, `${code}.jpg`);
}

const server = http.createServer(async (req, res) => {
  try {
    const code = req.url.slice(1);
    if (!code) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Помилка: не вказано код HTTP\n");
    }

    const filePath = getImagePath(code);

    // GET
    if (req.method === "GET") {
      try {
        const data = await fs.readFile(filePath);
        res.writeHead(200, { "Content-Type": "image/jpeg" });
        return res.end(data);
      } catch {
        try {
          const response = await superagent.get(`https://http.cat/${code}`).responseType("arraybuffer");
          const buffer = Buffer.from(response.body);
          await fs.writeFile(filePath, buffer);
          res.writeHead(200, { "Content-Type": "image/jpeg" });
          return res.end(buffer);
        } catch {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          return res.end("Картинка не знайдена на http.cat\n");
        }
      }
    }

    // PUT
    else if (req.method === "PUT") {
      const chunks = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", async () => {
        const buffer = Buffer.concat(chunks);
        try {
          await fs.writeFile(filePath, buffer);
          res.writeHead(201, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Картинка збережена у кеші\n");
        } catch {
          res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Помилка запису файлу\n");
        }
      });
    }

    // DELETE
    else if (req.method === "DELETE") {
      try {
        await fs.unlink(filePath);
        res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Картинка видалена з кешу\n");
      } catch {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Картинка не знайдена\n");
      }
    }

    else {
      res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Метод не дозволено\n");
    }
  } catch (err) {
    console.error(err);
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Внутрішня помилка сервера\n");
  }
});

server.listen(options.port, options.host, () => {
  console.log(`✅ Сервер запущено на http://${options.host}:${options.port}`);
});
