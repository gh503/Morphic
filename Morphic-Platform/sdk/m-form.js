import { morphic } from './morphic.js';

class MorphicForm extends HTMLElement {
    async connectedCallback() {
        // 确保组件挂载时属性已存在
        const appId = this.getAttribute('app-id');
        const modelName = this.getAttribute('model');

        console.log(`[m-form] 正在初始化应用: ${appId}, 模型: ${modelName}`);

        if (!appId || !modelName) {
            console.error("[m-form] 缺少 appId 或 model 属性");
            return;
        }

        try {
            // 1. 获取元数据
            const response = await fetch(`http://localhost:3001/api/schema/${appId}`);
            if (!response.ok) throw new Error(`无法获取 Schema: ${response.status}`);
            
            const schema = await response.json();
            console.log("[m-form] 获取到 Schema 定义:", schema);

            if (!schema || !schema.models) {
                this.innerHTML = `<div style="color:red">错误: 应用 ${appId} 未定义模型。</div>`;
                return;
            }

            const model = schema.models.find(m => m.tableName === modelName);
            if (!model) {
                this.innerHTML = `<div style="color:red">错误: 模型 ${modelName} 不存在。</div>`;
                return;
            }

            // 2. 异步渲染 UI
            await this.render(appId, model);
            
        } catch (err) {
            console.error("[m-form] 致命错误:", err);
            this.innerHTML = `<div style="color:red">初始化失败: ${err.message}</div>`;
        }
    }

    async render(appId, model) {
        // 预准备所有字段的 HTML 字符串
        const fieldPromises = model.fields.map(async (field) => {
            const label = `<label style="display:block; font-size:12px; color:#666; margin-top:12px; font-weight:bold; margin-bottom:4px;">${field.name.toUpperCase()}</label>`;
            
            // 逻辑 A: 固定选项 (Enum)
            if (field.options) {
                const optionsHtml = field.options.map(opt => 
                    `<option value="${opt.value}">${opt.label}</option>`
                ).join('');
                return `${label}<select name="${field.name}" style="width:100%; padding:8px; border:1px solid #ccc; border-radius:4px;">${optionsHtml}</select>`;
            }

            // 逻辑 B: 跨应用引用 (Reference)
            if (field.ref) {
                try {
                    console.log(`[m-form] 正在拉取引用数据: ${field.ref.appId} -> ${field.ref.table}`);
                    const refData = await morphic.db.query(field.ref.appId, field.ref.table);
                    const refOptions = refData.map(item => 
                        `<option value="${item.id}">${item[field.ref.displayField] || 'Unnamed'}</option>`
                    ).join('');
                    
                    return `
                        ${label}
                        <select name="${field.name}" style="width:100%; padding:8px; border:1px solid #ccc; border-radius:4px; background:#fffdf0;">
                            <option value="">-- 选择 ${field.ref.table} --</option>
                            ${refOptions}
                        </select>
                    `;
                } catch (e) {
                    console.warn(`[m-form] 无法加载引用数据: ${field.ref.appId}`, e);
                    return `${label}<div style="color:#999; font-size:11px;">(无法加载关联数据)</div><input name="${field.name}" type="text" placeholder="手动输入 ID">`;
                }
            }

            // 逻辑 C: 普通输入
            const typeMap = { 'int': 'number', 'date': 'date', 'string': 'text' };
            const inputType = typeMap[field.type] || 'text';
            return `
                ${label}
                <input name="${field.name}" type="${inputType}" required 
                       style="width:100%; padding:8px; border:1px solid #ccc; border-radius:4px; box-sizing:border-box;">
            `;
        });

        const fieldsHtmlArray = await Promise.all(fieldPromises);

        // 写入 DOM
        this.innerHTML = `
            <form id="morphic-inner-form" style="background:white; padding:20px; border-radius:8px; border:1px solid #ddd;">
                <div style="font-weight:bold; margin-bottom:15px; color:#333; border-bottom:1px solid #eee; padding-bottom:8px;">
                    📝 数据提交: ${model.tableName}
                </div>
                ${fieldsHtmlArray.join('')}
                <button type="submit" style="width:100%; margin-top:20px; padding:10px; background:#0078d4; color:white; border:none; border-radius:4px; cursor:pointer; font-weight:bold;">
                    确认提交
                </button>
            </form>
        `;

        // 提交事件绑定
        this.querySelector('form').onsubmit = async (e) => {
            e.preventDefault();
            const formData = new FormData(e.target);
            const payload = Object.fromEntries(formData.entries());

            try {
                const res = await fetch(`http://localhost:3001/api/${appId}/${model.tableName}`, {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json',
                        'x-morphic-app-id': appId 
                    },
                    body: JSON.stringify(payload)
                });

                if (res.ok) {
                    alert("保存成功！");
                    e.target.reset();
                } else {
                    const err = await res.json();
                    alert("保存失败: " + (err.message || "权限不足"));
                }
            } catch (fail) {
                alert("网络连接失败");
            }
        };
    }
}

// 注册组件
if (!customElements.get('m-form')) {
    customElements.define('m-form', MorphicForm);
}
console.log("✅ m-form 自定义组件注册成功");