# 河海大学常州校区导航

这是 Python 网页界面与 C++17 路线引擎组成的本地应用。文件夹名为「c语言版导航」。地图资源、源码和已编译的算法库都在本目录内；离线发行版另外附带 `runtime/`（Windows x64 的 Python 3.12 与 NiceGUI），可以整体复制到另一台 Windows x64 电脑。

## 启动

GitHub 仓库不包含 `runtime/` 目录。克隆或下载后，请先安装 Python 3.10 或更高版本，在本文件夹执行 `python -m pip install -r requirements.txt` 安装 **nicegui**（固定为 3.10.0），再运行 `python app.py`，浏览器会自动打开本地网页。

如果手上有随包的 `runtime/` 目录，也可以直接双击 **启动导航.bat**：它使用自带的 Python 和 NiceGUI，无需安装 Python、依赖或编译器，日常使用可以断网。使用期间保留启动窗口，在窗口中按 Ctrl+C 可停止服务。

默认地址为 `http://127.0.0.1:8080`。如果端口已被占用，可在本文件夹的 PowerShell 中改用 8081：

```powershell
python app.py --port 8081          # 已安装 Python 和 nicegui
.\启动导航.bat --port 8081         # 使用随包 runtime/ 时
```

## 使用

1. 默认起点是西门，终点是图书馆。点击「查询路线」即可在地图上看到路线和用时。也可切换地图上方的起点、终点、途经点模式，再点击建筑，或用右侧的地点选择框。
2. 选择步行或骑行，再选择距离最短、更省时间或平缓好走。可添加最多五个途经点，按添加顺序出行或自动排序。查询后调整条件，结果会随之更新。
3. 点击地图上的道路，或从「道路设置」选择路段。可修改正向坡度（反向自动取相反数），也可按方向封闭或恢复道路。设置仅在当前页面会话中生效。

地图含 25 个地点、50 条道路，其中 34 条为大路。道路距离、坡度、等待时间和食堂停留时间均为演示数据。

## 源码

| 文件 | 作用 |
| --- | --- |
| `app.py` | 用 NiceGUI 创建页面，接收用户输入并显示路线及各路段明细 |
| `campus_map.py`、`assets/` | 用校园底图、建筑轮廓和道路折线绘制交互地图，处理点选和缩放 |
| `navigation.py` | 用 Python 标准库 ctypes 调用 C++ 动态库，传入查询条件并读取结果 |
| `cpp/navigation.cpp` | 管理路网、坡度和封路规则，使用邻接表和 Dijkstra 计算路径，并比较途经点的访问顺序 |
| `native/navigation.dll` | 已编译的 Windows x64 算法库 |
| `runtime/` | 随包提供的 Windows x64 Python 3.12 和 NiceGUI 依赖；本仓库未包含，请按上文安装 nicegui |

以默认路线为例，点击查询后，Python 将起终点、出行偏好及本页的道路设置传给 C++。C++ 返回道路编号、距离和耗时，Python 按这些道路编号高亮地图。默认步行距离最短为 **555 米、8 分 54 秒**，更省时间为 **585 米、7 分 48 秒**。

## 修改和验证

修改 Python 界面后，重新启动服务即可。修改 C++ 源码后，先停止运行中的服务。以下两行分别用本机已安装的 Visual Studio C++ 工具或 MinGW-w64 重新编译、运行 Python 接口测试。

```powershell
.\runtime\python.exe -B build_native.py
.\runtime\python.exe -B -m unittest discover -s tests -v
```

没有 `runtime/` 时，把命令里的 `.\runtime\python.exe` 换成 `python` 即可。接口测试只用到标准库 `ctypes`，不需要安装 nicegui。

使用自己的 Python 环境时，可通过 `python -m pip install -r requirements.txt` 安装网页依赖。Linux、macOS 需要各自的 Python 环境和 C++17 编译器，在本目录执行 `python build_native.py` 后运行 `python app.py`。
