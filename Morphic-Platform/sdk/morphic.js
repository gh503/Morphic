let globalEventSource = null;
let listeners = new Set(); // 使用 Set 存储所有的回调函数

const API_BASE = 'http://localhost:3001/api';

export const morphic = {
    // 存储当前应用上下文
    currentAppId: null,

    setCurrentApp(appId) {
        this.currentAppId = appId;
    },

    terminateAppSession() {
        this.currentAppId = null;
    },

    db: {
        // 查询列表
        async query(appId, tableName) {
            const res = await fetch(`${API_BASE}/${appId}/${tableName}`, {
                headers: { 'x-morphic-app-id': morphic.currentAppId }
            });
            if (res.status === 403) throw new Error("权限不足");
            if (!res.ok) throw new Error('Query All failed');
            return res.json();
        },

        // 查询单条数据
        async getOne(appId, tableName, id) {
            const res = await fetch(`${API_BASE}/${appId}/${tableName}/${id}`, {
                headers: { 'x-morphic-app-id': morphic.currentAppId }
            });
            if (res.status === 403) throw new Error("权限不足");
            if (!res.ok) throw new Error('Query One failed');
            return res.json();
        },

        // 插入
        async insert(appId, tableName, data) {
            const res = await fetch(`${API_BASE}/${appId}/${tableName}`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'x-morphic-app-id': morphic.currentAppId 
                },
                body: JSON.stringify(data)
            });
            if (res.status === 403) throw new Error("权限不足");
            if (!res.ok) throw new Error('Insert failed');
            return res.json();
        },

        async update(appId, tableName, id, data) {
            const res = await fetch(`${API_BASE}/${appId}/${tableName}/${id}`, {
                method: 'PUT',
                headers: { 
                    'Content-Type': 'application/json',
                    'x-morphic-app-id': morphic.currentAppId 
                },
                body: JSON.stringify(data)
            });
            if (res.status === 403) throw new Error("权限不足");
            if (!res.ok) throw new Error('Update failed');
            return res.json();
        },

        async delete(appId, tableName, id) {
            const res = await fetch(`${API_BASE}/${appId}/${tableName}/${id}`, {
                method: 'DELETE',
                headers: { 'x-morphic-app-id': morphic.currentAppId }
            });
            if (res.status === 403) throw new Error("权限不足");
            if (!res.ok) throw new Error('Delete failed');
            return res.json();
        }
    },

    // 升级后的订阅逻辑
    subscribe(callback) {
        listeners.add(callback);

        // 如果长连接还没建立，就建立一个
        if (!globalEventSource) {
            console.log("[SDK] 正在建立全局实时总线连接...");
            globalEventSource = new EventSource('http://localhost:3001/api/events');
            
            globalEventSource.onmessage = (event) => {
                const data = JSON.parse(event.data);
                // 收到消息后，通知所有注册的回调
                listeners.forEach(fn => fn(data));
            };

            globalEventSource.onerror = () => {
                console.error("[SDK] 总线连接断开，尝试重连...");
            };
        }

        // 返回一个取消订阅的函数，防止内存泄漏
        return () => listeners.delete(callback);
    },

    // [新增] 基座专用的强力清理工具
    terminateAppSession() {
        listeners.clear(); // 瞬间清空所有回调，长连接依然保留
    },

    // 发送自定义事件
    async emit(eventName, payload) {
        await fetch(`http://localhost:3001/api/emit`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'x-morphic-app-id': morphic.currentAppId 
            },
            body: JSON.stringify({ eventName, payload })
        });
    }
};