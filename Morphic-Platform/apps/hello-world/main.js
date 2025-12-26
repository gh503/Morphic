import { morphic } from '../../sdk/morphic.js';

export async function mount(container) {
    // 1. 初始 UI 结构
    container.innerHTML = `
        <div style="max-width: 900px; display: grid; grid-template-columns: 1fr 350px; gap: 30px;">
            <div id="task-section">
                <h2 style="margin-top:0;">📝 任务协同中心</h2>
                <div id="task-list" style="display: flex; flex-direction: column; gap: 15px;">
                    加载任务中...
                </div>
            </div>
            
            <div id="form-section">
                <h3 style="margin-top:0;">➕ 新建任务</h3>
                <m-form app-id="hello-world" model="user_tasks"></m-form>
                
                <div style="margin-top:20px; padding:15px; background:#e7f3ff; border-radius:8px; font-size:13px; color:#005a9e;">
                    <strong>💡 小贴士：</strong><br>
                    关联产品后，系统将自动穿透查询库存状态，实现跨部门信息对齐。
                </div>
            </div>
        </div>
    `;

    // 2. 定义渲染列表的函数
    const renderList = async () => {
        try {
            const tasks = await morphic.db.query('hello-world', 'user_tasks');
            const listContainer = document.getElementById('task-list');

            if (tasks.length === 0) {
                listContainer.innerHTML = '<div style="color:#999; padding:20px; background:white; border-radius:8px; text-align:center;">暂无任务，请在右侧创建</div>';
                return;
            }

            // 先渲染任务基础骨架
            listContainer.innerHTML = tasks.reverse().map(task => {
                const priorityMap = { 1: '🔴 紧急', 2: '🟡 普通', 3: '🔵 稍后' };
                return `
                    <div class="task-card" style="background:white; padding:18px; border-radius:10px; box-shadow:0 2px 8px rgba(0,0,0,0.05); border-left: 5px solid ${task.priority == 1 ? '#ff4d4f' : '#1890ff'};">
                        <div style="display:flex; justify-content:space-between; align-items:start;">
                            <h4 style="margin:0 0 8px 0; color:#333;">${task.title}</h4>
                            <span style="font-size:12px; background:#f0f0f0; padding:2px 8px; border-radius:4px;">${priorityMap[task.priority] || '未知'}</span>
                        </div>
                        
                        <div id="product-info-${task.id}" style="margin-top:12px; padding-top:12px; border-top:1px dashed #eee; font-size:13px; color:#666;">
                            ${task.related_product_id ? '🔄 正在同步关联产品的库存状态...' : '🔘 未关联产品'}
                        </div>
                        
                        <div style="margin-top:10px; font-size:11px; color:#999;">截止日期: ${task.deadline || '未设置'}</div>
                    </div>
                `;
            }).join('');

            // 3. 执行穿透查询：为每个有关联的任务拉取实时数据
            tasks.forEach(async (task) => {
                if (task.related_product_id) {
                    const infoDiv = document.getElementById(`product-info-${task.id}`);
                    try {
                        const product = await morphic.db.getOne('inventory', 'products', task.related_product_id);
                        
                        if (product && !product.error) {
                            const isLow = product.quantity < 10;
                            infoDiv.innerHTML = `
                                <div style="display:flex; align-items:center; gap:8px;">
                                    <span style="background:#fff7e6; color:#fa8c16; padding:2px 6px; border-radius:4px; font-size:11px;">关联库存</span>
                                    <strong>${product.name}</strong> 
                                    <span>(当前存量: <b style="color:${isLow ? '#f5222d' : '#52c41a'}">${product.quantity}</b>)</span>
                                    ${isLow ? '<span style="color:#f5222d; font-size:12px;">⚠️ 需补货</span>' : ''}
                                </div>
                            `;
                        } else {
                            infoDiv.innerHTML = '<span style="color:#999;">🚫 关联产品不存在或已被删除</span>';
                        }
                    } catch (err) {
                        infoDiv.innerHTML = '<span style="color:#ff4d4f;">❌ 权限不足，无法查看库存</span>';
                    }
                }
            });

        } catch (e) {
            console.error("加载任务列表失败:", e);
        }
    };

    // 4. 初始化渲染
    renderList();

    // 5. 订阅实时更新
    morphic.subscribe((msg) => {
        // 如果是自己的任务表更新，或者关联的库存表更新，都重新渲染
        if ((msg.appId === 'hello-world' && msg.tableName === 'user_tasks') || 
            (msg.appId === 'inventory' && msg.tableName === 'products')) {
            renderList();
        }
    });
}