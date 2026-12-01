# Clack Clack 安安补丁

安安是为 Clack Clack 增加的一只橘白小猫，带白鼻梁、白胸口、白袜和橘色环纹尾巴。支持原版的键鼠同步和换猫动画。

## 和安安玩

- 米白键帽和橙黄强调键搭配深色外壳。键盘默认开启霓虹，彩光从键帽下方和前沿向右滚动。按下的键会额外亮起，松开后渐暗。
- 趴睡时霓虹会调暗。开启减少动画时，霓虹会显示静态彩色灯带。隐私模式或暂停同步时，灯效会关闭。
- 大约 25 秒没有键鼠活动，安安会趴下睡觉。再次打字或移动鼠标时会醒来。
- 轻点脑袋，或在头上来回移动鼠标，安安会眯眼并冒出爱心。
- 按住猫身可以提起安安。在窗口里快速来回晃两下再松开，安安会变成转圈眼，头顶出现小星星，随后恢复。

如果鼠标完全穿透已开启，可以先用系统托盘菜单关闭完全穿透。

## 安装

1. 在 [最新发布](https://github.com/bingxuanll/clack-clack-anan/releases/latest) 的 **Assets** 下载 `Clack-Clack-Anan-Windows-x64.zip`。
2. 解压整个 ZIP。如果 Clack Clack 已在运行，从小猫的右键菜单或系统托盘退出程序，然后双击 `Install-Anan.cmd`。
3. 打开桌面或开始菜单中的 **Clack Clack**。在 **设置 → 通用 → 外观与动效 → 猫咪品种** 选择 **安安**。

适用于采用默认安装位置的 [Clack Clack 0.2.35 Windows x64](https://github.com/Chingyim/Clack-Clack/releases/tag/v0.2.35)。首次运行需要联网获取 Node.js 便携运行时。如果电脑上没有 Clack Clack，安装程序会从作者的发布页下载安装向导。运行时和官方安装器均会校验 SHA-256。

## 跟进更新

- 想接收通知，可在 [仓库主页](https://github.com/bingxuanll/clack-clack-anan) 的 **Watch → Custom** 勾选 **Releases**。
- 更新时退出 Clack Clack，下载并解压新的 ZIP，再运行 `Install-Anan.cmd`。同一官方基础版本上的安安补丁可以覆盖更新。
- Clack Clack 内置更新走作者的官方渠道。更新官方程序后，需要使用与新版本匹配的安安补丁。每次发布会标明兼容的官方版本。

## 发布新版

验证新的补丁后，递增 `anan-patch.json` 的 `version`，将 `Install-Anan.cmd`、`patch.cjs`、`anan-patch.json` 和 `README.md` 打包成 `Clack-Clack-Anan-Windows-x64.zip`。在 GitHub Releases 创建同版本号的标签（例如 `v1.0.1`），上传 ZIP，在说明里写明兼容的 Clack Clack 版本和改动，再发布。固定的 [最新发布链接](https://github.com/bingxuanll/clack-clack-anan/releases/latest) 会指向新的正式版。

`node patch.cjs --build <匹配的官方程序> <生成的文件>` 可离线校验补丁是否能复现预期文件。`anan-patch.json` 保存安安版本、匹配的官方程序与校验值、资源增量，以及生成结果的校验值。要支持不同的官方版本，需要重新制作资源增量并验证安装与动画。

原应用由 [Chingyim](https://github.com/Chingyim/Clack-Clack) 发布。本仓库保存安安补丁和安装脚本。
