const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database(process.env.DB_PATH);
db.serialize(() => {
    db.run("INSERT INTO products (name, stock) VALUES ('Morphic 核心芯片', 99)");
});