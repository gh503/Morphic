const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const sqlite3 = require('sqlite3').verbose();

const APPS_DIR = path.resolve(__dirname, '../apps');
const DB_PATH = path.resolve(__dirname, '../morphic_main.db');
const db = new sqlite3.Database(DB_PATH);

let clients = [];

// --- 权限检查系统 ---
function checkPermission(targetAppId, requesterAppId, action) {
    if (targetAppId === requesterAppId) return true;
    const sPath = path.join(APPS_DIR, targetAppId, 'schema.morphic');
    if (!fs.existsSync(sPath)) return true;
    try {
        const schema = JSON.parse(fs.readFileSync(sPath, 'utf-8'));
        const perms = schema.permissions;
        if (!perms) return true;
        if (perms.public && perms.public.includes(action)) return true;
        if (perms.whitelist && perms.whitelist[requesterAppId] && perms.whitelist[requesterAppId].includes(action)) return true;
    } catch (e) { return false; }
    return false;
}

// --- 自动化规则引擎核心 ---
function runWorkflowEngine(triggerApp, triggerTable, updatedData) {
    // 从自动化规则表中查询匹配的规则
    db.all(`SELECT * FROM automation_rules WHERE trigger_app = ? AND trigger_table = ?`, 
    [triggerApp, triggerTable], (err, rules) => {
        if (err || !rules || rules.length === 0) return;

        rules.forEach(rule => {
            const fieldValue = updatedData[rule.condition_field];
            // 如果数据中不包含这个字段，跳过该规则
            if (fieldValue === undefined) return;

            const threshold = parseFloat(rule.condition_value);
            let isTriggered = false;

            // 执行逻辑判断
            switch (rule.condition_operator) {
                case '<':  isTriggered = (actualValue < threshold); break;
                case '>':  isTriggered = (actualValue > threshold); break;
                case '==': isTriggered = (actualValue == threshold); break;
                case '<=': isTriggered = (actualValue <= threshold); break;
                case '>=': isTriggered = (actualValue >= threshold); break;
            }

            if (isTriggered) {
                console.log(`[Workflow] 触发规则: ${rule.rule_name}`);
                try {
                    const actionData = JSON.parse(rule.action_template);
                    const keys = Object.keys(actionData);
                    const sql = `INSERT INTO ${rule.action_table} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`;
                    
                    db.run(sql, Object.values(actionData), function(err) {
                        if (!err) {
                            console.log(`[Workflow] 自动操作成功: 在 ${rule.action_app} 中生成数据`);
                            // 广播通知目标应用有新数据
                            broadcast({ type: 'DATA_UPDATED', appId: rule.action_app, tableName: rule.action_table });
                            // 发送一个全局自定义事件通知用户
                            broadcast({ 
                                type: 'CUSTOM_EVENT', 
                                from: 'WorkflowEngine', 
                                name: 'automation', 
                                payload: { text: `自动化已触发: ${rule.rule_name}` } 
                            });
                        }
                    });
                } catch (e) { console.error("[Workflow] 模板解析失败", e); }
            }
        });
    });
}

function broadcast(msg) {
    clients.forEach(c => c.write(`data: ${JSON.stringify(msg)}\n\n`));
}

// --- 数据库同步逻辑 (略，保持与之前一致) ---
async function syncDatabase(appId, schemaPath) {
    if (!fs.existsSync(schemaPath)) return;
    const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf-8'));
    const typeMap = { "string": "VARCHAR(255)", "date": "DATETIME", "int": "INTEGER" };
    db.serialize(() => {
        (schema.models || []).forEach(model => {
            const cols = model.fields.map(f => `${f.name} ${typeMap[f.type] || 'TEXT'}`).join(", ");
            db.run(`CREATE TABLE IF NOT EXISTS ${model.tableName} (id INTEGER PRIMARY KEY AUTOINCREMENT, ${cols});`, () => {
                model.fields.forEach(f => {
                    db.run(`ALTER TABLE ${model.tableName} ADD COLUMN ${f.name} ${typeMap[f.type] || 'TEXT'}`, () => {});
                });
            });
        });
    });
}

// --- HTTP 网关服务 ---
http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-morphic-app-id');
    res.setHeader('Content-Type', 'application/json');

    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

    const url = new URL(req.url, `http://${req.headers.host}`);
    const parts = url.pathname.split('/').filter(p => p);
    const requesterAppId = req.headers['x-morphic-app-id'];

    // 1. SSE 实时总线
    if (url.pathname === '/api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive' });
        clients.push(res);
        req.on('close', () => clients = clients.filter(c => c !== res));
        return;
    }

    // 2. 应用发现
    if (url.pathname === '/api/apps') {
        const list = fs.readdirSync(APPS_DIR).map(f => {
            const p = path.join(APPS_DIR, f, 'manifest.json');
            return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p)) : null;
        }).filter(a => a);
        return res.end(JSON.stringify(list));
    }

    // 3. Schema 路由
    if (parts[0] === 'api' && parts[1] === 'schema' && parts[2]) {
        const sPath = path.join(APPS_DIR, parts[2], 'schema.morphic');
        if (fs.existsSync(sPath)) res.end(fs.readFileSync(sPath, 'utf-8'));
        else res.end(JSON.stringify({error: "Not Found"}));
        return;
    }

    // 4. 自定义事件发射
    if (url.pathname === '/api/emit' && req.method === 'POST') {
        let body = '';
        req.on('data', c => body += c);
        req.on('end', () => {
            const data = JSON.parse(body);
            broadcast({ type: 'CUSTOM_EVENT', from: requesterAppId, name: data.eventName, payload: data.payload });
            res.end(JSON.stringify({status: "ok"}));
        });
        return;
    }

    // 5. 通用 CRUD (带自动化引擎钩子)
    if (parts[0] === 'api' && parts.length >= 3) {
        const [_, targetAppId, tableName, id] = parts;
        const action = req.method === 'GET' ? 'read' : 'write';

        if (!checkPermission(targetAppId, requesterAppId, action)) {
            res.statusCode = 403; return res.end(JSON.stringify({error: "Forbidden"}));
        }

        if (req.method === 'GET') {
            const query = id ? `SELECT * FROM ${tableName} WHERE id = ?` : `SELECT * FROM ${tableName}`;
            db[id ? 'get' : 'all'](query, id ? [id] : [], (err, data) => res.end(JSON.stringify(data || [])));
        } else if (req.method === 'DELETE') {
            const [_, targetAppId, tableName, id] = parts;
            if (!id) {
                res.statusCode = 400;
                return res.end(JSON.stringify({ error: "Missing ID for delete" }));
            }

            db.run(`DELETE FROM ${tableName} WHERE id = ?`, [id], (err) => {
                res.end(JSON.stringify({ status: "deleted", error: err }));
            });
        }else if (req.method === 'PUT') {
            const [_, targetAppId, tableName, id] = parts;
            if (!id) {
                res.statusCode = 400;
                return res.end(JSON.stringify({ error: "Missing ID for update" }));
            }

            let body = '';
            req.on('data', c => body += c);
            req.on('end', () => {
                const data = JSON.parse(body);
                const keys = Object.keys(data);
                // 构建 SET key1=?, key2=? 语句
                const setClause = keys.map(k => `${k} = ?`).join(', ');
                const sql = `UPDATE ${tableName} SET ${setClause} WHERE id = ?`;
                
                db.run(sql, [...Object.values(data), id], function(err) {
                    if (!err) {
                        // 更新后同样广播通知
                        broadcast({ type: 'DATA_UPDATED', appId: targetAppId, tableName });
                    }
                    res.end(JSON.stringify({ 
                        status: "updated", 
                        changes: this.changes, 
                        error: err ? err.message : null 
                    }));
                });
            });
        } else if (req.method === 'POST') {
            let body = '';
            req.on('data', c => body += c);
            req.on('end', () => {
                const data = JSON.parse(body);
                const keys = Object.keys(data);
                const sql = `INSERT INTO ${tableName} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`;
                db.run(sql, Object.values(data), function(err) {
                    if (!err) {
                        // A. 基础广播
                        broadcast({ type: 'DATA_UPDATED', appId: targetAppId, tableName });
                        // B. 启动自动化引擎 (异步执行，不阻塞主线程)
                        runWorkflowEngine(targetAppId, tableName, data);
                    }
                    res.end(JSON.stringify({id: this.lastID, error: err ? err.message : null}));
                });
            });
        }
        return;
    }
}).listen(3001, () => console.log("🚀 Morphic 3.0 Engine Running on 3001"));

async function bootstrap() {
    const folders = fs.readdirSync(APPS_DIR);
    for (const f of folders) {
        const mPath = path.join(APPS_DIR, f, 'manifest.json');
        if (fs.existsSync(mPath)) {
            const m = JSON.parse(fs.readFileSync(mPath));
            await syncDatabase(m.id, path.join(APPS_DIR, f, 'schema.morphic'));
        }
    }
}
bootstrap();