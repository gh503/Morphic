import { morphic } from '../../sdk/morphic.js';

export async function mount(container) {
    let isEditing = false;
    let currentRuleId = null;

    // 渲染主框架
    container.innerHTML = `
        <div style="max-width: 1000px; padding: 20px; font-family: sans-serif;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
                <h2 style="margin: 0; color: #333;">⚡ 自动化工作流中心</h2>
                <button id="btn-new" style="padding: 8px 16px; background: #6200ea; color: white; border: none; border-radius: 4px; cursor: pointer;">+ 新建规则</button>
            </div>

            <div id="editor-panel" style="display: none; background: #fff; padding: 20px; border: 1px solid #ddd; border-radius: 8px; margin-bottom: 30px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
                <h4 id="editor-title" style="margin-top: 0;">创建新规则</h4>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                    <div style="grid-column: span 2;">
                        <label style="font-size: 12px; color: #666;">规则名称</label>
                        <input id="rule_name" style="width: 100%; padding: 8px; margin-top: 4px;" placeholder="例如：库存预警任务">
                    </div>
                    <div>
                        <label style="font-size: 12px; color: #666;">当应用 (Trigger App)</label>
                        <input id="t_app" style="width: 100%; padding: 8px;" placeholder="inventory">
                    </div>
                    <div>
                        <label style="font-size: 12px; color: #666;">监控表 (Table)</label>
                        <input id="t_table" style="width: 100%; padding: 8px;" placeholder="products">
                    </div>
                    <div style="grid-column: span 2; display: flex; gap: 10px; align-items: flex-end; background: #f9f9f9; padding: 10px; border-radius: 4px;">
                        <div style="flex: 2;">
                            <label style="font-size: 11px;">如果字段</label>
                            <input id="c_field" style="width: 100%; padding: 6px;" placeholder="quantity">
                        </div>
                        <div style="flex: 1;">
                            <label style="font-size: 11px;">判断符</label>
                            <select id="c_op" style="width: 100%; padding: 6px;">
                                <option value="<">小于</option>
                                <option value="==">等于</option>
                                <option value=">">大于</option>
                                <option value=">=">不小于</option>
                                <option value="<=">不大于</option>
                            </select>
                        </div>
                        <div style="flex: 1;">
                            <label style="font-size: 11px;">阈值</label>
                            <input id="c_val" style="width: 100%; padding: 6px;" placeholder="10">
                        </div>
                    </div>
                    <div>
                        <label style="font-size: 12px; color: #666;">执行应用 (Action App)</label>
                        <input id="a_app" style="width: 100%; padding: 8px;" placeholder="hello-world">
                    </div>
                    <div>
                        <label style="font-size: 12px; color: #666;">目标表 (Table)</label>
                        <input id="a_table" style="width: 100%; padding: 8px;" placeholder="user_tasks">
                    </div>
                    <div style="grid-column: span 2;">
                        <label style="font-size: 12px; color: #666;">动作模板 (JSON)</label>
                        <textarea id="a_temp" style="width: 100%; height: 60px; padding: 8px; font-family: monospace;" placeholder='{"title": "补货任务", "priority": 1}'></textarea>
                    </div>
                </div>
                <div style="margin-top: 20px; display: flex; gap: 10px;">
                    <button id="save-rule" style="background: #2e7d32; color: white; border: none; padding: 10px 20px; border-radius: 4px; cursor: pointer;">确认保存</button>
                    <button id="cancel-edit" style="background: #ccc; border: none; padding: 10px 20px; border-radius: 4px; cursor: pointer;">取消</button>
                </div>
            </div>

            <div id="rules-container">
                <h4 style="color: #666; border-bottom: 2px solid #eee; padding-bottom: 8px;">已激活的规则</h4>
                <div id="rules-list">正在加载规则...</div>
            </div>
        </div>
    `;

    // --- 核心逻辑函数 ---

    const loadRules = async () => {
        const rules = await morphic.db.query('workflow-editor', 'automation_rules');
        const list = document.getElementById('rules-list');
        if (rules.length === 0) {
            list.innerHTML = '<p style="color: #999; text-align: center; padding: 40px;">暂无自动化规则</p>';
            return;
        }

        list.innerHTML = rules.map(rule => `
            <div style="background: white; border: 1px solid #eee; padding: 15px; border-radius: 6px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <div style="font-weight: bold; color: #333;">${rule.rule_name}</div>
                    <div style="font-size: 13px; color: #666; margin-top: 4px;">
                        当 <span style="color:#0078d4">${rule.trigger_app}.${rule.trigger_table}</span> 
                        满足 <span style="color:#d32f2f">${rule.condition_field} ${rule.condition_operator} ${rule.condition_value}</span>
                        👉 在 <span style="color:#2e7d32">${rule.action_app}</span> 创建数据
                    </div>
                </div>
                <div style="display: flex; gap: 8px;">
                    <button class="edit-btn" data-id="${rule.id}" style="padding: 5px 10px; background: #f0f0f0; border: 1px solid #ddd; cursor: pointer;">编辑</button>
                    <button class="del-btn" data-id="${rule.id}" style="padding: 5px 10px; background: #ffebee; color: #c62828; border: 1px solid #ffcdd2; cursor: pointer;">删除</button>
                </div>
            </div>
        `).join('');

        // 绑定删除按钮
        list.querySelectorAll('.del-btn').forEach(btn => {
            btn.onclick = async () => {
                if (confirm('确认删除此规则？')) {
                    // 假设后端支持 DELETE，如果不支持可扩展 loader.js。目前我们用简单的 POST 模拟或扩展 loader
                    await fetch(`http://localhost:3001/api/workflow-editor/automation_rules/${btn.dataset.id}`, { method: 'DELETE' });
                    loadRules();
                }
            };
        });

        // 绑定编辑按钮
        list.querySelectorAll('.edit-btn').forEach(btn => {
            btn.onclick = () => {
                const rule = rules.find(r => r.id == btn.dataset.id);
                showEditor(rule);
            };
        });
    };

    const showEditor = (rule = null) => {
        const panel = document.getElementById('editor-panel');
        panel.style.display = 'block';
        if (rule) {
            isEditing = true;
            currentRuleId = rule.id;
            document.getElementById('editor-title').innerText = "修改规则";
            document.getElementById('rule_name').value = rule.rule_name;
            document.getElementById('t_app').value = rule.trigger_app;
            document.getElementById('t_table').value = rule.trigger_table;
            document.getElementById('c_field').value = rule.condition_field;
            document.getElementById('c_op').value = rule.condition_operator;
            document.getElementById('c_val').value = rule.condition_value;
            document.getElementById('a_app').value = rule.action_app;
            document.getElementById('a_table').value = rule.action_table;
            document.getElementById('a_temp').value = rule.action_template;
        } else {
            isEditing = false;
            document.getElementById('editor-title').innerText = "创建新规则";
            document.getElementById('editor-form-content')?.reset(); // 如果是form的话
            // 简单清空
            ['rule_name','t_app','t_table','c_field','c_val','a_app','a_table','a_temp'].forEach(id => document.getElementById(id).value = '');
        }
    };

    // 保存逻辑
    document.getElementById('save-rule').onclick = async () => {
        const ruleData = {
            rule_name: document.getElementById('rule_name').value,
            trigger_app: document.getElementById('t_app').value,
            trigger_table: document.getElementById('t_table').value,
            condition_field: document.getElementById('c_field').value,
            condition_operator: document.getElementById('c_op').value,
            condition_value: document.getElementById('c_val').value,
            action_app: document.getElementById('a_app').value,
            action_table: document.getElementById('a_table').value,
            action_template: document.getElementById('a_temp').value
        };

        if (isEditing) {
            // 更新逻辑 (需要 loader.js 支持 PUT，或者我们用 POST 带 ID)
            await fetch(`http://localhost:3001/api/workflow-editor/automation_rules/${currentRuleId}`, {
                method: 'POST', // 很多简单后端用 POST 来兼容更新
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(ruleData)
            });
        } else {
            await morphic.db.insert('workflow-editor', 'automation_rules', ruleData);
        }

        document.getElementById('editor-panel').style.display = 'none';
        loadRules();
    };

    document.getElementById('btn-new').onclick = () => showEditor();
    document.getElementById('cancel-edit').onclick = () => document.getElementById('editor-panel').style.display = 'none';

    // 初始加载
    loadRules();
}