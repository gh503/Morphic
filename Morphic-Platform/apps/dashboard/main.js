import { morphic } from '../../sdk/morphic.js';

// 记录图表实例，防止重复创建
let myChart = null;

export async function mount(container) {
    // 动态加载 Chart.js 脚本 (如果还没加载)
    if (!window.Chart) {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/chart.js';
        document.head.appendChild(script);
        await new Promise(r => script.onload = r);
    }

const render = async () => {
        const tasks = await morphic.db.query('hello-world', 'user_tasks');
        
        // 统计数据
        const counts = { 1: 0, 2: 0, 3: 0 };
        tasks.forEach(t => counts[t.priority] = (counts[t.priority] || 0) + 1);

        container.innerHTML = `
            <div style="padding: 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
                <div style="background: white; padding: 20px; border-radius: 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.05); height: 350px;">
                    <h3 style="margin-top:0;">📊 任务优先级分布</h3>
                    <div style="position: relative; height: 280px; width: 100%;">
                        <canvas id="priorityChart"></canvas>
                    </div>
                </div>
                
                <div style="background: white; padding: 20px; border-radius: 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.05); height: 350px; overflow-y: auto;">
                    <h3 style="margin-top:0;">🔔 最近系统事件</h3>
                    <div id="event-log" style="font-family: monospace; font-size: 12px; color: #666;"></div>
                </div>
            </div>
        `;

        const ctx = document.getElementById('priorityChart').getContext('2d');
        if (myChart) myChart.destroy();

        myChart = new Chart(ctx, {
            type: 'pie',
            data: {
                labels: ['🔴 紧急', '🟡 普通', '🔵 稍后'],
                datasets: [{
                    data: [counts[1], counts[2], counts[3]],
                    backgroundColor: ['#ff4d4f', '#ffc107', '#1890ff'],
                    borderWidth: 1
                }]
            },
            options: { 
                responsive: true, 
                maintainAspectRatio: false, // 必须设为 false，它才会填满父容器的 280px 高度
                plugins: {
                    legend: { position: 'bottom' }
                }
            }
        });
    };

    render();
    
    // 订阅全局更新：只要有人提交任务，图表立刻自动刷新！
    morphic.subscribe((msg) => {
        if (msg.tableName === 'user_tasks') render();
    });
}