const fs = require('fs');
const path = require('path');

const schemaPath = path.join(__dirname, '../apps/hello-world/schema.morphic');
const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf-8'));

function generateSQL(schema) {
    const typeMap = { "string": "VARCHAR(255)", "date": "DATETIME" };
    
    const columns = schema.fields.map(f => {
        return `${f.name} ${typeMap[f.type] || 'TEXT'}`;
    }).join(", ");

    return `CREATE TABLE IF NOT EXISTS ${schema.tableName} (id INTEGER PRIMARY KEY AUTOINCREMENT, ${columns});`;
}

console.log("--- Morphic Engine 转换结果 ---");
console.log(generateSQL(schema));