# 科学调优单店模型 Demo

面向餐饮企业客户的引导式单店模型诊断 Demo。预装“米湘小碗菜”31家门店模拟数据，支持完整体验：

1. 诊断准备
2. 经营目标卡
3. 数据上传与体检
4. 单店模型体检
5. 门店 A-E 分层
6. 复制边界与新店审批卡
7. 90天行动计划
8. 10页报告预览与打印

## 启动

使用工作区提供的 Node.js：

```bash
/Users/ping/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node server.mjs
```

然后访问 `http://127.0.0.1:4173`。

## 数据导入

- CSV：浏览器直接解析。
- JSON：接受门店对象数组，或 `{ "stores": [...] }`。
- XLSX：由本地服务调用 `parse_xlsx.py` 解析标准模板。

页面内可下载标准 CSV 模板。所有诊断进度保存在浏览器本地存储中。
