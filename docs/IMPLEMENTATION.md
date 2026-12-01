# 技术实现文档 v1.0

## 1. 目录及模块职责
```text
index.html
assets/css/reset.css
assets/css/variables.css
assets/css/style.css
assets/images/seal-social-reference.png
assets/images/seal-medical-reference.png
assets/js/startup.js
assets/js/config.js
assets/js/auth.js
assets/js/data.js
assets/js/storage.js
assets/js/utils.js
assets/js/app.js
tests/index.html
tests/test.js
docs/REQUIREMENTS.md
docs/IMPLEMENTATION.md
docs/UI_SPEC.md
docs/TEST_PLAN.md
docs/DEPLOYMENT.md
AGENTS.md
CODEX_START.md
README.md
.gitignore
.nojekyll
```
startup 管理启动前提交拦截、旧密码查询串清理和加载失败提示；config 管理演示密码、存储键、默认值和版本；auth 管理会话状态；data 初始化虚构数据；storage 序列化和异常处理；utils 负责月份、金额、校验；app 负责视图、事件、表单及表格渲染。2026-12-01为修复直接打开文件时ES module被CORS阻止的问题，改为普通脚本：startup同步加载，config、utils、data、storage、auth、app依次defer加载。各文件使用IIFE隔离，函数注册到唯一`window.SocialInsuranceDemo`命名空间；不再使用import/export，不增加第三方依赖或构建步骤。

## 2. 数据结构
```js
const model = {
  schemaVersion: 1,
  queryDate: '2026-01-01', // 仅格式示例，实际初始值为本地日期
  person: { name: '示例人员', idMasked: '示例-****', socialNo: 'DEMO-001' },
  months: { pension: 0, medical: 0, maternity: 0, maternityMedical: 0, injury: 0, unemployment: 0 },
  records: [
    { id: 'demo-1', period: '202512', unitCode: 'DEMO01', pension: null,
      medical: null, medicalTier: '', maternity: null, maternityType: '',
      injury: null, unemployment: null }
  ],
  notes: '',
  referenceId: 'DEMO-REF-001',
  units: [
    { code: '910004', name: '社保局南山分局个人缴费窗口' },
    { code: '930004', name: '南山失业人员代缴医疗保险库' }
  ]
};
```
2026-12-01备注修订沿用上述模型：`referenceId` 对应界面“验真码（模拟）”，不增加或重命名数据字段；`notes` 是兼容保留的历史自由备注，不再从编辑页改写或在固定备注中显示。数据版本、存储键及默认值不变。
同日用户明确要求第6点恢复原图两行单位，`defaults.units`改为上面两组公共映射，其余默认值、schema及存储键不变。读取旧单组`DEMO01 / 示例单位`时仅在编辑草稿中换为这两组；自定义单组保留首组并优先补默认第二组，若编号重复则补另一组；已有两组及以上不变。进入编辑不迁移覆写存储，只有用户保存时提交草稿。单位编号、分隔符、名称分别用安全span呈现，文本仍与formatter结果一致，原图默认编号起x310、名称起x430。
金额使用整数分或 null；输入时先验证十进制字符串，再精确转换为整数分，拒绝超出安全整数范围的数字。编号均为字符串。记录使用独立ID，不以年月或单位编号为主键。同月可重复。排序采用年月升序及稳定原始顺序；渲染不改变持久化内容。累计月数不参与自动计算。

## 3. 初始化与日期
以本地日期构造年月索引 year*12+monthIndex，减1得到结束月，再依次生成24个月；不直接对月末 Date 对象调用 setMonth，避免跨月溢出。使用稳定的演示ID。首次访问初始化；有合法存储则恢复。查询日期改动只改变日期字段，编辑时必要提示范围差异，不删除或重建数据。

## 4. 视图状态与保存
未验证时只显示密码视图；验证通过进入编辑。密码仅是本地演示常量，明确告知不能保护隐私，不声称哈希或隐藏脚本等于认证。会话标志与数据键分离；访问异常时不显示虚假成功。编辑使用独立草稿，保存前校验全量字段，通过后一次写入；写入失败保留草稿并提示。预览从保存成功的数据生成，返回编辑保留字段。用户输入使用 textContent 或 DOM 属性，不以 innerHTML 插入。

两个表单均使用`onsubmit="return false"`阻止原生GET，密码输入不设name。提交按钮HTML初始disabled/data-startup-pending，startup在捕获阶段拒绝ready之前的提交；app完成事件绑定和初始视图后设置ready=true并启用按钮。DOMContentLoaded后仍未ready则显示startup-error。即使入口文件缺失也不会将密码提交至地址栏。清理旧password查询串时不读取或记录参数值，history限制由try/catch处理。

app启动前检查CONFIG、字段数组及全部必需API函数是否存在；任一依赖未加载则直接返回，保持未ready和按钮禁用，交由DOMContentLoaded启动错误提示。不能仅因app.js文件本身执行了就认定依赖完整。

## 5. 数据校验
日期合法；YYYYMM 必须六位且月份01—12；累计月数非负安全整数；金额可空或非负且最多两位小数；ID唯一；单位映射编号不重复；编号保留前导零；字符串不执行 HTML。所有数据必须为模拟或脱敏内容，禁止预置真实身份信息。

`utils.formatReferenceNotes(model)`固定六条转写文字，仅以模板字符串插入`referenceId`和有序`units`。固定日期不读取`queryDate`。编辑页只读textarea显示该函数结果，三类变量的input事件重新生成文字；提交时克隆草稿并保存变量，不读取只读框，因此旧`notes`无损保留。预览按换行创建span/textContent及换行文本节点，编号、续行和单位缩进由CSS控制；网址不生成a元素。禁止HTML解释和任何官方验证请求。

## 6. 表格及兼容性
历年参保年限表列为六险种；明细使用语义化table、thead、tbody、scope及colspan/rowspan表达字段关系。编辑表格容器单独横向滚动，不让整体页面横向溢出。预览使用1206px设计宽度、1009/959px两张表及33.87px明细行高。44px导航可见标题为“社保参保证明”，按用户最新要求隐藏并清空其下括号文字；入口/编辑保留可见模拟文字，浏览器标题及h1无障碍说明保留模拟用途。返回操作为左箭头，右侧参考SVG仅装饰且aria-hidden。`#preview-frame`提供可用宽度，`#preview-content`通过transform等比缩放；在进入预览、窗口resize、字体就绪时重算并同步实际显示高度。缩放不影响编辑表单或业务数据。

原章资源：两张280×262px本地PNG分别裁自用户最新原图的`(493,2033,280,262)`和`(812,2033,280,262)`区域（1206×2622原始像素坐标），仅包含公章及公共机构/日期，没有整张证明或个人信息。解码RGBA逐像素与原图对应区域相同。移除继承的EXIF/XMP等元数据后保留相同IDAT和颜色数据；P11以SHA-256锁定两张最终资产，避免再次被替换或遗漏。imagegen提取曾改变字形，结果已舍弃且未纳入项目。

`.reference-seals`位于备注后，设计宽1102px、高270px；两个figure相对它的left为403/722px，图像各280×262px，预留尺寸避免异步加载时截断。图片内“2026年11月30日”是原图固定日期，不随查询时间重绘；figcaption提供相同的公共机构/日期语义文字。没有新增印章生成、验真、图片导出或其他产品操作。

## 7. 测试与交付
原生浏览器测试页通过普通script加载纯函数，断言月份连续、金额精度、空值、独立记录、存储校验；集成iframe保留真实入口的classic/defer脚本顺序，在任何应用脚本执行前安装内存存储。测试需通过HTTP读取入口。可用Python标准库`python3 -m http.server 8000`本地运行，无应用运行时依赖。测试不得改写用户真实浏览器数据。没有iPhone真机则明确未验证。Codex不进行Git操作或部署。
