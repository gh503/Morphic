const sqlite3 = require('sqlite3').verbose();

// 从环境变量获取数据库位置
const dbPath = process.env.DB_PATH;
if (!dbPath) {
    console.error("[App] 未接收到数据库路径环境变量！");
    process.exit(1);
}

const db = new sqlite3.Database(dbPath);

console.log("[App: Hello-World] 尝试写入初始数据...");

// 使用 serialize 确保顺序执行
db.serialize(() => {
    db.run(`INSERT INTO user_tasks (title, deadline) VALUES (?, ?)`, 
        ['学习 Morphic 架构', new Date().toISOString()], 
        function(err) {
            if (err) console.error("[App] 写入失败:", err.message);
            else console.log(`[App] 数据写入成功，ID: ${this.lastID}`);
        }
    );
    db.run(`INSERT INTO app_logs (event, level) VALUES (?, ?)`, 
        ['系统初始化成功', 'INFO']
    );
});