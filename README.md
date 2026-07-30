# 星途桌宠

这是一个仅包含照片中央戴眼镜男子的 Windows 透明桌面宠物。

## 下载

- [下载 v0.1.0 Windows 便携版](https://github.com/aaaddd135-cloud/zhuochong/releases/tag/v0.1.0)

## 使用

- 双击 `release/Xingtu-Desktop-Pet-0.1.0-portable.exe` 直接运行，无需安装。
- 桌宠会在屏幕范围内爬行、跳跃，并尝试沿可见应用窗口的边缘攀爬或停栖。
- 按住鼠标左键可以把桌宠拖到屏幕中的任意位置；松开后它会继续自主活动。
- 右键桌宠打开语录菜单，左键选择一条语录；语录会以气泡显示约 6.5 秒。
- 使用系统托盘中的“暂停活动”“隐藏桌宠”“开机启动”和“退出”控制应用。

应用只使用 `glasses-crawler` 这一个角色，不包含照片中的其他人物。

## 开发

```powershell
npm.cmd install
npm.cmd run dev
```

验证并生成便携 EXE：

```powershell
npm.cmd run verify
npm.cmd run build:exe
```
##  演示
<img width="119" height="98" alt="image" src="https://github.com/user-attachments/assets/c6a0494f-8c4b-4d4c-ad8d-39a9ec422576" />
