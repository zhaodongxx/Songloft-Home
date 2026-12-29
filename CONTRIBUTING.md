# 参与测试

使用 Python 3.12 运行 python tests/home_test.py 和 python tests/bridge_test.py。前端可运行 node --check frontend/home.js 和 node --check frontend/family.js。安装 Edge 与 playwright-core 后在根目录执行 node tests/mobile.cjs。测试使用模拟接口并向 artifacts 写入截图。

设备反馈请注明音箱型号、固件、插件版本、Home 版本、宿主版本、复现口令和实际听到的结果。请用虚构的示例，勿提交个人数据。回归时检查家庭点播、未命中回退、家居控制、停止续播和插件断开后的行为。
