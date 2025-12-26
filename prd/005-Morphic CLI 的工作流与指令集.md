既然我们已经确定了“垂直打通”的策略，接下来的关键就是确立 **Morphic CLI (命令行工具)** 的设计逻辑。

在 Morphic 框架中，CLI 是连接“开发者意图”与“系统形态”的桥梁。它负责根据你的模型定义，触发后端的代码生成、数据库的物理变更以及前端的元数据注入。

这一步我们将设计 **Morphic CLI 的工作流与指令集**。

---

## 1. Morphic CLI 的核心使命

CLI 工具需要完成从“零”到“可运行应用”的四个生命周期阶段：

1. **Init (初始化)：** 创建符合 Morphic 规范的应用目录结构。
2. **Gen (形态生成)：** 读取 `.morphic` 模型，生成对应语言（C++/Rust/Go 等）的存根代码。
3. **Migrate (数据同步)：** 将模型字段映射到数据库，处理表结构变更。
4. **Dev (开发调试)：** 启动基座沙箱，挂载当前开发的应用进行热重载调试。

---

## 2. 开发者操作流设计

假设你要增加“文件管理”应用，你的操作路径应该是极简的：

```bash
# 1. 创建应用模板（选择你想要的语言）
morphic new file-manager --lang rust

# 2. 编辑模型定义 (使用你之前设想的字段)
vi ./file-manager/schema.morphic

# 3. 执行形态转换 (生成代码和数据库表)
morphic gen

# 4. 启动调试环境
morphic run

```

---

## 3. `morphic gen` 指令背后的逻辑分发

这是最体现“架构职能”的一步。当你输入 `morphic gen` 时，系统内部发生以下协同：

| 目标层级 | 动作描述 | 产物示例 |
| --- | --- | --- |
| **数据库层** | 对比当前 DB 状态与模型定义。 | `UPDATE table_meta ...` |
| **后端层** | 根据 `--lang` 标识，调用对应的语言模板引擎。 | `struct.rs` / `binding.h` |
| **前端层** | 提取 `ui-hint` 字段，生成动态表单配置。 | `form_config.json` |
| **基座层** | 更新 `apps.config`，为新应用分配专属路由。 | `Route: /api/file-manager` |

---

## 4. Morphic 目录结构标准 (The Layout)

为了让 CLI 能够准确解析，每个 Morphic 子应用必须遵循以下“标准物理结构”：

```text
/file-manager
  ├── schema.morphic      # 核心：模型字段定义 (YAML/JSON)
  ├── manifest.json       # 描述：应用元数据、语言、权限
  ├── /backend            # 后端：存放生成的存根及开发者编写的逻辑
  │   └── src/            # 比如 Rust 或 C++ 的源码
  ├── /web                # 前端：原生 JS/HTML/CSS
  │   └── index.js        # 导出 Web Components 挂载逻辑
  └── /assets             # 资源：图标、多语言翻译文件

```

---

## 5. 关键技术点：语言模板 (Language Blueprints)

为了支持 C++、Rust、Go 等，Morphic-Engine 内部需要一套 **“蓝图系统”**。

* 你不需要为每种语言写复杂的编译器。
* 你只需要为每种语言准备一套 **代码模板 (Templates)**，通过简单的字符串替换，将 `.morphic` 里的 `field_name` 填入模板中的 `struct` 或 `class` 定义中。

---

## 下一步：准备第一个“工程原型”

设计到这里，我们已经完成了从 **架构 -> 通讯 -> 需求 -> 指令** 的全套闭环。