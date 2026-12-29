# 参与测试

使用 Python 3.12 运行 python tests/home_test.py 和 python tests/bridge_test.py。前端可运行 node --check frontend/home.js 和 node --check frontend/family.js。安装 Edge 与 playwright-core 后在根目录执行 node tests/mobile.cjs。测试使用模拟接口并向 artifacts 写入截图。

设备反馈请注明音箱型号、固件、插件版本、Home 版本、宿主版本、复现口令和实际听到的结果。请用虚构的示例，勿提交个人数据。回归时检查家庭点播、未命中回退、家居控制、停止续播和插件断开后的行为。

## 单仓库开发

插件源自 songloft-org/songloft-plugin-miot，导入自 zhaodongxx/songloft-plugin-miot 的 9551aa5005e4153de0c1470293c17e1bf554ea42。保留原始许可证、第三方声明和作者说明，详见 plugins/miot。子目录中的上游发布历史与独立仓库约定供参考。本项目以根目录工作流为准，无需初始化子模块。

运行 python tests/bootstrap_test.py 检查自动安装。构建见 docs/install.md。发布时更新 VERSION、变更记录及必要的插件清单版本。发布工作流从本仓库编译插件，检查全新安装和重复初始化，通过后生成同一版本的发布资产。请勿向仓库提交家庭配置、.env、真实对话或媒体文件。
