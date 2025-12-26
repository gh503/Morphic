在 **Morphic** 架构中，解决完“怎么造”的问题后，紧接着必须解决“**怎么连**”。

由于你的后端支持多语言（C++, Rust, Go, Python等），前端又是原生开发，如果通信设计不当，系统会变成一堆互相无法理解的“孤岛”。因此，下一步的核心是：**定义 Morphic 统一总线协议（The Unified Bus Protocol）**。

这是整个系统的“神经通路”，它分为**前端桥接（JS Bridge）**和**后端侧车（Sidecar Proxy）**两部分。

---

## 1. 后端：侧车接入协议（Sidecar Proxy Protocol）

为了让不同语言的后端程序能够接入，我们不强迫开发者集成复杂的 SDK，而是采用 **“Local Sidecar”** 模式。

### **工作原理：**

* 每个子应用后端启动时，基座会为其分配一个唯一的 **Unix Domain Socket** 或 **Local Loopback Port**。
* 子应用通过这个“本地出口”与基座通信。

### **协议职能分工：**

* **控制面（Control Plane）：** 子应用上报健康状态、注册动态路由。
* **数据面（Data Plane）：** * **入站请求：** 基座将 HTTP 请求解析后，通过轻量级 RPC（如极简的 JSON-RPC）转发给子应用。
* **出站调用：** 子应用若需访问数据库或发送邮件，只需向侧车发请求，由基座统一代理。



---

## 2. 前端：原生 JS 桥接规范（Native Bridge）

由于不使用 Vue/React，子应用通过原生 **ES Modules** 导出。为了能让子应用“指挥”基座，基座会注入一个全局对象 `window.morphic`。

### **核心 API 设计：**

* **数据交互：** `morphic.db.query('model_name', {filter})` —— 子应用无需关心后端在哪，直接向基座要数据。
* **界面协同：** `morphic.ui.toast('Success')` 或 `morphic.ui.openModal(componentID)` —— 统一 UI 体验。
* **事件监听：** `morphic.on('sys:file_uploaded', callback)` —— 实现跨应用联动。

---

## 3. 通信生命周期（Sequence of a Request）

当一个用户在“文件管理”点击“重命名”时，系统内部的流转如下：

1. **UI 层：** 原生按钮触发 `morphic.request('/api/files/rename', data)`。
2. **基座层：** 识别请求属于 `StorageCenter` 应用，查找其对应的 Sidecar 地址。
3. **语言层：** 请求被投递给 **Rust 编写的后端进程**。
4. **执行层：** Rust 完成逻辑，通过侧车向数据库发指令。
5. **反馈层：** 结果原路返回，基座更新全局状态，通知前端 UI 刷新。

---

## 4. 关键交付物：`morphic-bridge.h/js/rs`

为了方便开发，框架需要预先准备好各语言的“最小化接入头文件”：

* **morphic.js：** 子应用前端引入，封装了 `window.morphic` 的所有调用。
* **morphic.h / morphic.rs：** 子应用后端引入，封装了 Socket 监听和标准 JSON 响应格式。

---

## 5. 阶段性设计方案：Morphic 统一总线规范

| 维度 | 规范内容 |
| --- | --- |
| **物理层** | 本地 IPC (Unix Domain Socket) + WebSocket (前端实时) |
| **应用层协议** | JSON-RPC 2.0 (简单、跨语言友好) |
| **寻址方式** | 基于 `AppID` 路由，例如 `morphic://storage/rename` |
| **隔离性** | 每个子应用拥有独立的管道，基座进行流量监控 |

---