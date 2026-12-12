# 1跨境 · 跨境物流运费计算器

在浏览器内对比同一票货的两份货代报价，支持按公斤与按整票计价，输出整票已录费用、单件成本和差额。

- [线上工具](https://1kuajing.com/)
- 空白附加费标为待确认，明确免收或已包含的费用填 0。
- 两份报价使用同一币种，填写商品件数后可计算单件成本并下载 CSV。
- 数据在当前浏览器页面计算，刷新后清空。

在仓库目录运行 `python3 -m http.server 8765`，然后打开 [本地预览](http://localhost:8765/)。GitHub Pages 使用仓库中的静态文件和 `CNAME`。搜索和分享元数据位于首页，站点地图位于 `sitemap.xml`。

## 双语页面维护

中文入口为 `/`，英文入口为 `/en/`。旧链接 `/?lang=en` 在脚本加载后切到英文并更新地址，保留其他参数和锚点。页面内切换语言不会刷新表单。

只编辑根目录 `index.html`，用 `data-en` 标注纯文本译文，属性译文使用 `data-en-href` 等。修改后运行 `python3 scripts/build_en.py`，将生成的 `en/index.html` 一起提交。运行 `python3 scripts/build_en.py --check` 可检查两页是否同步。生成脚本只依赖 Python 3 标准库。

两页共用计算逻辑和样式，各自提供 canonical、语言互链、分享图和结构化数据。分享图分别为 `share.jpg` 和 `en/share.jpg`。试算使用手动录入的报价，不提供实时运价。
