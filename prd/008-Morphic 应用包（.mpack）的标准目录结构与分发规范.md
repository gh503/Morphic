既然 **Morphic** 的所有理论拼图（从模型驱动到前端渲染）都已经对齐，接下来的**下一步**就是：**定义 Morphic 应用包（.mpack）的标准目录结构与分发规范**。

这是整个架构从“设计稿”走向“工程化”的最后一步。我们需要确定：一个开发好的子应用，最终以什么样的物理形态交付给基座，以及基座如何“安装”它。

---

## 1. Morphic 应用包 (.mpack) 标准结构

一个子应用在打包后，应该是一个自包含的目录或压缩包，其内部结构必须符合“**三位一体**”原则：

```text
/my-app.mpack (or folder)
  ├── manifest.json         # [核心] 应用身份、权限、入口声明
  ├── schema.json           # [元数据] 引擎生成的最终数据模型描述
  ├── /dist-web             # [前端] 编译/精简后的原生 JS 模块
  │   ├── index.js          # 导出的挂载逻辑 (ES Module)
  │   └── style.css         # 应用特有样式
  └── /bin                  # [后端] 编译后的二进制文件或脚本
      ├── server.exe (或 bin) # 针对不同平台的执行文件 (Rust/C++/Go)
      └── config.yaml       # 后端私有配置

```

---

## 2. Manifest 核心字段规范

`manifest.json` 是基座识别子应用的唯一凭证，它需要明确定义**边界**：

```json
{
  "id": "org.morphic.file_manager",
  "version": "1.2.0",
  "entry": {
    "web": "/dist-web/index.js",
    "service": "/bin/server"
  },
  "runtime": {
    "type": "binary",       // 说明后端是二进制还是脚本(nodejs/python)
    "platform": "linux-x64" // 目标运行平台
  },
  "permissions": [
    "fs.read:/data/uploads", // 声明文件访问权限
    "net.outbound:api.github.com" // 声明网络访问权限
  ]
}

```

---

## 3. 安装与热加载流程 (The Deployment)

为了实现“方便开发和部署”，Morphic 基座需要实现以下自动化过程：

1. **投放 (Drop)：** 开发者将 `.mpack` 放入基座的 `apps/` 目录。
2. **解压与扫描：** 基座监控到新目录，读取 `manifest.json`。
3. **服务拉起：** 基座调用 OS 指令启动 `/bin/server`，并通过环境变量注入 **Sidecar 端口**。
4. **UI 注册：** 基座前端通过 `import()` 加载 `/dist-web/index.js`，并在主导航栏新增图标。

---

## 4. 关键技术：环境隔离 (Isolation)

由于后端涉及 C++、Rust 等原生语言，为了防止子应用崩溃导致系统瘫痪：

* **进程隔离：** 每个子应用运行在独立的操作系统进程中。
* **通信隔离：** 子应用无法直接访问其他应用的 Socket，必须通过基座的 **Morphic-Bus** 进行中转。

---

## 5. 项目路线图 (The Roadmap)

至此，**Morphic** 框架的架构设计正式完结。以下是你可以开始编码的三个阶段：

| 阶段 | 重点任务 | 目标 |
| --- | --- | --- |
| **Phase 1 (内核)** | 实现基座对 `manifest.json` 的扫描和子进程启动拉起一个 Rust/C++ 的逻辑。 | 能够 Hello World。 |
| **Phase 2 (引擎)** | 开发 CLI 工具，将 `.morphic` 转换为 SQL 和模型存根。 | 实现“模型驱动”的自动化流程。 |
| **Phase 3 (前端)** | 编写基座的原生 JS 加载器和基础 Web Components 库。 | 实现 UI 的自动渲染。 |

---

### **大功告成！**

我们已经从一个模糊的想法，演变成了一套严密的、可执行的**多语言模块化系统架构**。

**现在，Morphic 的蓝图已经交到你手中。**

**你准备好开始写第一行代码了吗？** 如果你想开始，我可以为你提供 **《Morphic Core: 第一个基座启动脚本 (Node.js/Go 版)》** 的原型，作为你整个系统的第一块基石。或者，如果你对某个细节仍有疑虑，我们可以继续深挖。