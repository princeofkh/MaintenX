import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";

const db = new Database("maintenx.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT,
    role TEXT,
    site TEXT,
    email TEXT,
    trust_score INTEGER DEFAULT 0,
    total_submissions INTEGER DEFAULT 0,
    validated_submissions INTEGER DEFAULT 0,
    total_mttr_saved INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS knowledge_cards (
    id TEXT PRIMARY KEY,
    title TEXT,
    equipment TEXT,
    site TEXT,
    failure_description TEXT,
    root_cause TEXT,
    solution_steps TEXT,
    tags TEXT,
    mttr_minutes INTEGER,
    parts_used TEXT,
    submitted_by TEXT,
    submission_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    validation_status TEXT DEFAULT 'pending',
    validated_by TEXT,
    validation_date DATETIME,
    reuse_count INTEGER DEFAULT 0,
    trust_score_contribution INTEGER DEFAULT 10
  );

  CREATE TABLE IF NOT EXISTS badges (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    badge_name TEXT,
    awarded_date DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Seed initial user if empty
const userCount = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
if (userCount.count === 0) {
  db.prepare("INSERT INTO users (id, name, role, site, email, trust_score) VALUES (?, ?, ?, ?, ?, ?)")
    .run("u1", "Alex Rivera", "Technician", "Site A", "alex@maintenx.io", 450);
  db.prepare("INSERT INTO users (id, name, role, site, email, trust_score) VALUES (?, ?, ?, ?, ?, ?)")
    .run("u2", "Sarah Chen", "Expert", "Site A", "sarah@maintenx.io", 980);
}

async function startServer() {
  const app = express();
  app.use(express.json());
  const PORT = 3000;

  // API Routes
  app.get("/api/users/:id", (req, res) => {
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
    res.json(user);
  });

  app.get("/api/leaderboard", (req, res) => {
    const users = db.prepare("SELECT * FROM users ORDER BY trust_score DESC LIMIT 10").all();
    res.json(users);
  });

  app.get("/api/cards", (req, res) => {
    const { status, site, query } = req.query;
    let sql = "SELECT * FROM knowledge_cards WHERE 1=1";
    const params = [];

    if (status) {
      sql += " AND validation_status = ?";
      params.push(status);
    }
    if (site) {
      sql += " AND site = ?";
      params.push(site);
    }
    if (query) {
      sql += " AND (title LIKE ? OR equipment LIKE ? OR tags LIKE ?)";
      const q = `%${query}%`;
      params.push(q, q, q);
    }

    sql += " ORDER BY submission_date DESC";
    const cards = db.prepare(sql).all(...params);
    res.json(cards);
  });

  app.post("/api/cards", (req, res) => {
    const card = req.body;
    const id = `c${Date.now()}`;
    db.prepare(`
      INSERT INTO knowledge_cards (
        id, title, equipment, site, failure_description, root_cause, 
        solution_steps, tags, mttr_minutes, parts_used, submitted_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, card.title, card.equipment, card.site, card.failure_description, 
      card.root_cause, JSON.stringify(card.solution_steps), card.tags, 
      card.mttr_minutes, card.parts_used, card.submitted_by
    );
    res.json({ id });
  });

  app.patch("/api/cards/:id/validate", (req, res) => {
    const { status, validated_by } = req.body;
    db.prepare(`
      UPDATE knowledge_cards 
      SET validation_status = ?, validated_by = ?, validation_date = CURRENT_TIMESTAMP 
      WHERE id = ?
    `).run(status, validated_by, req.params.id);

    if (status === 'approved') {
      // Update user stats
      const card = db.prepare("SELECT submitted_by, mttr_minutes FROM knowledge_cards WHERE id = ?").get(req.params.id) as any;
      db.prepare(`
        UPDATE users 
        SET trust_score = trust_score + 50, 
            validated_submissions = validated_submissions + 1,
            total_mttr_saved = total_mttr_saved + ?
        WHERE id = ?
      `).run(card.mttr_minutes, card.submitted_by);
    }

    res.json({ success: true });
  });

  app.get("/api/stats", (req, res) => {
    const totalCards = db.prepare("SELECT COUNT(*) as count FROM knowledge_cards WHERE validation_status = 'approved'").get() as any;
    const totalMTTR = db.prepare("SELECT SUM(mttr_minutes) as sum FROM knowledge_cards WHERE validation_status = 'approved'").get() as any;
    const siteStats = db.prepare("SELECT site, COUNT(*) as count FROM knowledge_cards GROUP BY site").all();
    
    res.json({
      totalCards: totalCards.count,
      totalMTTR: totalMTTR.sum || 0,
      siteStats
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
