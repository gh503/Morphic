import { morphic } from '../../sdk/morphic.js';

export async function mount(container) {
    container.innerHTML = `
        <div style="max-width: 800px;">
            <h2>📦 库存助手</h2>
            <m-form app-id="inventory" model="products"></m-form>
            <h3 style="margin-top:40px;">当前库存清单</h3>
            <div id="product-list">正在加载实时数据...</div>
        </div>
    `;

    const renderList = async () => {
        // 1. 防御性检查：如果用户切走了应用，product-list 就不存在了
        const listContainer = document.getElementById('product-list');
        if (!listContainer) return; 

        try {
            const products = await morphic.db.query('inventory', 'products');
            if (products.length === 0) {
                listContainer.innerHTML = '<p style="color:#999">暂无库存数据</p>';
                return;
            }
            listContainer.innerHTML = `
                <table style="width:100%; border-collapse:collapse; background:white; border-radius:8px; overflow:hidden; box-shadow:0 2px 5px rgba(0,0,0,0.05)">
                    <tr style="background:#f8f9fa; text-align:left;">
                        <th style="padding:12px;">品名</th><th style="padding:12px;">数量</th><th style="padding:12px;">状态</th>
                    </tr>
                    ${products.map(p => `
                        <tr style="border-top:1px solid #eee;">
                            <td style="padding:12px;">${p.name}</td>
                            <td style="padding:12px;">${p.quantity}</td>
                            <td style="padding:12px;">${p.quantity < 10 ? '<span style="color:red">⚡ 需补货</span>' : '<span style="color:green">✅ 充足</span>'}</td>
                        </tr>
                    `).join('')}
                </table>
            `;
        } catch (e) {
            console.error("加载清单失败:", e);
        }
    };

    // 初次加载
    renderList();

    // 订阅逻辑：关键在于过滤消息类型
    morphic.subscribe(async (msg) => {
        // 【重要】只在收到数据库更新通知时才执行逻辑
        // 必须排除 CUSTOM_EVENT，否则 emit('info') 会导致死循环
        if (msg.type === 'DATA_UPDATED' && msg.appId === 'inventory' && msg.tableName === 'products') {
            console.log("[Inventory] 收到数据更新，刷新列表并发送通知");
            await renderList();
            
            // 发送通知，基座会广播 CUSTOM_EVENT 类型消息
            await morphic.emit('info', { 
                text: `库存系统已自动同步最新变更` 
            });
        }
    });
}