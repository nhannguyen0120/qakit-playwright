import http from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export interface DemoServerHandle {
  readonly baseUrl: string;
  readonly dbPath: string;
  close(): Promise<void>;
}

const STOREFRONT_HTML = `<!doctype html>
<html>
  <body>
    <h1>Storefront</h1>
    <div id="login-box">
      <input id="email" placeholder="Email" />
      <input id="password" type="password" placeholder="Password" />
      <button id="login-btn">Sign In</button>
    </div>
    <div id="order-box" style="display:none">
      <p id="welcome"></p>
      <input id="item" placeholder="Item" />
      <input id="qty" type="number" value="1" />
      <button id="place-order-btn">Place Order</button>
      <p id="order-result"></p>
    </div>
    <script>
      document.getElementById('login-btn').onclick = () => {
        const email = document.getElementById('email').value;
        document.getElementById('login-box').style.display = 'none';
        document.getElementById('order-box').style.display = 'block';
        document.getElementById('welcome').textContent = 'Welcome ' + email;
      };
      document.getElementById('place-order-btn').onclick = async () => {
        const item = document.getElementById('item').value;
        const qty = Number(document.getElementById('qty').value);
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ item, qty }),
        });
        const data = await res.json();
        document.getElementById('order-result').textContent = 'Order Created: ' + data.id;
      };
    </script>
  </body>
</html>`;

const ADMIN_HTML = `<!doctype html>
<html>
  <body>
    <h1>Admin Portal</h1>
    <div id="orders"></div>
    <p id="admin-status"></p>
    <script>
      async function loadOrders() {
        const res = await fetch('/api/orders');
        const list = await res.json();
        const root = document.getElementById('orders');
        root.innerHTML = '';
        for (const o of list) {
          const row = document.createElement('div');
          row.className = 'order-row';
          row.innerHTML = '<span>' + o.id + ' (' + o.status + ')</span> ';
          const btn = document.createElement('button');
          btn.className = 'approve-btn';
          btn.textContent = 'Approve';
          btn.onclick = async () => {
            await fetch('/api/orders/' + o.id + '/approve', { method: 'POST' });
            document.getElementById('admin-status').textContent = 'Approved ' + o.id;
            loadOrders();
          };
          row.appendChild(btn);
          root.appendChild(row);
        }
      }
      loadOrders();
    </script>
  </body>
</html>`;

export async function startDemoServer(dir: string, port = 0): Promise<DemoServerHandle> {
  const dbPath = path.join(dir, "demo.db");
  const db = new DatabaseSync(dbPath);
  db.exec(`
    DROP TABLE IF EXISTS orders;
    CREATE TABLE orders (
      id TEXT PRIMARY KEY,
      item TEXT NOT NULL,
      qty INTEGER NOT NULL,
      status TEXT NOT NULL
    );
  `);

  let seq = 1;
  const server = http.createServer(async (req, res) => {
    const url = req.url ?? "/";

    if (req.method === "GET" && url === "/storefront") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(STOREFRONT_HTML);
      return;
    }

    if (req.method === "GET" && url === "/admin") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(ADMIN_HTML);
      return;
    }

    if (req.method === "GET" && url === "/api/orders") {
      const rows = db.prepare("SELECT id, item, qty, status FROM orders ORDER BY id DESC").all();
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(rows));
      return;
    }

    if (req.method === "POST" && url === "/api/orders") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const parsed = JSON.parse(body) as { item: string; qty: number };
      const id = `ORD-${String(seq++).padStart(3, "0")}`;
      db.prepare("INSERT INTO orders (id, item, qty, status) VALUES (?, ?, ?, ?)").run(
        id,
        parsed.item,
        parsed.qty,
        "CREATED",
      );
      res.writeHead(201, { "content-type": "application/json" });
      res.end(JSON.stringify({ id, item: parsed.item, qty: parsed.qty, status: "CREATED" }));
      return;
    }

    const approveMatch = /^\/api\/orders\/([A-Z0-9-]+)\/approve$/.exec(url);
    if (req.method === "POST" && approveMatch) {
      const id = approveMatch[1]!;
      db.prepare("UPDATE orders SET status = 'APPROVED' WHERE id = ?").run(id);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id, status: "APPROVED" }));
      return;
    }

    res.writeHead(404);
    res.end("Not Found");
  });

  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const assignedPort = (server.address() as { port: number }).port;

  return {
    baseUrl: `http://127.0.0.1:${assignedPort}`,
    dbPath,
    async close() {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    },
  };
}
