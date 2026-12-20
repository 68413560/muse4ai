import type { DocArticle } from "../types";
import { FACTS } from "../facts";
import { REPO } from "../site";

// Build 5.5 (AC-CM-03, AC-CM-08) — the experimental macOS build, contributed in public PR #33. Source of truth:
// desktop/macos/README.txt, which ships in the zip. Stated plainly: experimental, not signed with an Apple developer
// ID and not notarized, what a macOS runner checks for every release, what one contributor did on a real Mac, and
// what does not work on a Mac yet. The step that happens inside the app reuses a screenshot of that same screen.

const MAC = FACTS.mac;

export const DOCS_MAC: DocArticle[] = [
  {
    slug: "install-macos",
    chapter: "start",
    order: 5,
    advanced: true,
    title: { en: `Run ${FACTS.productName} on macOS (experimental)`, vi: `Chạy ${FACTS.productName} trên macOS (thử nghiệm)`, zh: `在 macOS 上运行 ${FACTS.productName}（实验版）` },
    summary: {
      en: "Install the experimental, unsigned build on an Apple-silicon Mac, get past the macOS warning and know what does not work on a Mac yet.",
      vi: "Cài bản thử nghiệm chưa ký số trên máy Mac dùng chip Apple, vượt qua cảnh báo của macOS và biết những gì chưa chạy trên Mac.",
      zh: "在 Apple 芯片的 Mac 上安装未签名的实验版，通过 macOS 的安全提示，并了解哪些功能在 Mac 上还不能用。在此之前请先阅读已知限制。",
    },
    before: [
      {
        en: `The macOS build is experimental. It is the same app as on Windows, packed as a zip for Apple-silicon Macs, and it was contributed by a community member. For every release, a macOS 15 machine builds it, checks its signature, installs it with the script in the zip, starts it and quits it. A contributor used an earlier build on one Apple-silicon Mac to sign in to Muse, create an employee and run image tasks through an agent; we have not repeated that on a Mac of our own yet.`,
        vi: `Bản macOS là bản thử nghiệm. Đây là đúng app như trên Windows, đóng thành gói zip cho máy Mac dùng chip Apple, do một thành viên cộng đồng đóng góp. Với mỗi bản phát hành, một máy macOS 15 dựng gói, kiểm chữ ký, cài bằng tệp cài trong gói, mở app rồi thoát. Một người đóng góp đã dùng một bản trước đó trên một máy Mac chip Apple để đăng nhập Muse, tạo nhân viên và chạy việc tạo ảnh qua agent; chúng tôi chưa tự lặp lại việc đó trên máy Mac của mình.`,
        zh: `macOS 版是实验版。它与 Windows 上的应用相同，打包成适用于 Apple 芯片 Mac 的 zip，由一位社区成员贡献。每次发布时，都会有一台 macOS 15 机器构建它、检查签名、用压缩包内的脚本安装、启动并退出。一位贡献者曾在一台 Apple 芯片的 Mac 上用较早的构建登录 Muse、创建员工并通过智能体运行图片任务；我们尚未在自己的 Mac 上重复这一过程。`,
      },
      {
        en: `You need ${MAC.requires.en}. There is no build for Intel Macs. The app is not signed with an Apple developer ID and is not notarized, so macOS warns you the first time you open the install script.`,
        vi: `Bạn cần ${MAC.requires.vi}. Chưa có bản cho máy Mac dùng chip Intel. App chưa được ký bằng Apple developer ID và chưa được Apple công chứng (notarize), nên macOS sẽ cảnh báo ở lần đầu bạn mở tệp cài.`,
        zh: `你需要${MAC.requires.zh}。没有适用于 Intel Mac 的构建。该应用未使用 Apple 开发者 ID 签名，也未经公证，因此首次打开安装脚本时 macOS 会发出警告。`,
      },
      {
        en: `${FACTS.productName} is a non-commercial, open-source research project and is not affiliated with Meta. Get the zip from the [download page](/download) when one is listed there, or build it from the [source code](${REPO.url}) in the \`desktop\` folder.`,
        vi: `${FACTS.productName} là dự án nghiên cứu phi thương mại, mã nguồn mở và không liên kết với Meta. Lấy gói zip ở [trang tải về](/download) khi trang đó có gói macOS, hoặc tự dựng từ [mã nguồn](${REPO.url}) trong thư mục \`desktop\`.`,
        zh: `${FACTS.productName} 是一个非商业、开源的研究项目，与 Meta 无关联。当 [下载页面](/download) 列出 zip 时，从那里获取；或在 \`desktop\` 文件夹中从 [源代码](${REPO.url}) 构建。`,
      },
    ],
    steps: [
      {
        title: { en: "Check and unzip the download", vi: "Kiểm và giải nén gói tải về", zh: "检查并解压下载的文件" },
        body: {
          en: `The file is named \`${MAC.archive}\`. In Terminal, run the command below in your Downloads folder and compare the result with the SHA-256 on the [download page](/download). Then double-click the zip: Finder unpacks it into a folder with \`Muse4AI.app\`, \`${MAC.installer}\` and \`README.txt\`.`,
          vi: `Tệp có tên \`${MAC.archive}\`. Trong Terminal, chạy lệnh bên dưới ở thư mục Tải về rồi so kết quả với mã SHA-256 trên [trang tải về](/download). Sau đó bấm đúp vào tệp zip: Finder giải nén thành một thư mục có \`Muse4AI.app\`, \`${MAC.installer}\` và \`README.txt\`.`,
          zh: `文件名为 \`${MAC.archive}\`。在“终端”中，于“下载”文件夹里运行下面的命令，并将结果与 [下载页面](/download) 上的 SHA-256 比较。然后双击该 zip：访达会把它解压为一个文件夹，其中有 \`Muse4AI.app\`、\`${MAC.installer}\` 和 \`README.txt\`。`,
        },
        code: { lang: "bash", text: `cd ~/Downloads\nshasum -a 256 ${MAC.archive}` },
      },
      {
        title: { en: "Run the install script", vi: "Chạy tệp cài", zh: "运行安装脚本" },
        body: {
          en: `Double-click \`${MAC.installer}\`. macOS refuses it the first time because the script is not signed:\n- **macOS 15 and later** — open **System Settings › Privacy & Security**, scroll to **Security**, press **Open Anyway** beside the file name, then confirm.\n- **macOS 13 and 14** — right-click the file, choose **Open**, then **Open** again.\n\nThe script asks a running ${FACTS.productName} to quit, copies the new app next to the installed one, removes the download quarantine, signs the app on your Mac and only then puts it in place and opens it. If any step fails, the copy you already had stays. It installs to \`/Applications\`, or to \`~/Applications\` when your account may not change \`/Applications\`.\n\nIf you would rather install by hand, first quit Muse4AI from its menu bar icon and move the old Muse4AI.app to the Trash. Do not merge a new bundle into an existing one. Your data is outside the app and stays. Run the commands below from the unzipped folder.`,
          vi: `Bấm đúp vào \`${MAC.installer}\`. Lần đầu macOS sẽ chặn vì tệp cài chưa được ký số:\n- **macOS 15 trở lên** — mở **Cài đặt hệ thống › Quyền riêng tư & Bảo mật**, kéo xuống mục **Bảo mật**, bấm **Vẫn mở** bên cạnh tên tệp rồi xác nhận.\n- **macOS 13 và 14** — bấm chuột phải vào tệp, chọn **Mở**, rồi **Mở** lần nữa.\n\nTệp cài yêu cầu ${FACTS.productName} đang chạy thoát ra, chép app mới vào bên cạnh bản đang cài, gỡ dấu cách ly của tệp tải về, ký app ngay trên máy Mac của bạn, rồi mới đặt vào chỗ và mở app. Nếu một bước nào hỏng, bản bạn đang có vẫn còn nguyên. App được cài vào \`/Applications\`, hoặc vào \`~/Applications\` khi tài khoản của bạn không được sửa \`/Applications\`.\n\nNếu muốn cài bằng tay, trước hết thoát Muse4AI từ biểu tượng thanh menu rồi chuyển Muse4AI.app cũ vào Thùng rác. Không chép gộp gói mới vào app cũ. Dữ liệu nằm ngoài app và được giữ lại. Chạy các lệnh bên dưới từ thư mục đã giải nén.`,
          zh: `双击 \`${MAC.installer}\`。由于脚本未签名，macOS 第一次会拒绝打开：\n- **macOS 15 及更高版本** — 打开 **系统设置 › 隐私与安全性**，滚动到 **安全性**，点按文件名旁的 **仍要打开**，然后确认。\n- **macOS 13 和 14** — 右键点按该文件，选择 **打开**，然后再次选择 **打开**。\n\n脚本会请正在运行的 ${FACTS.productName} 退出，把新应用拷贝到已安装版本旁边，移除下载隔离标记，在你的 Mac 上为应用签名，然后才将它放到位并打开。如果任何一步失败，你原有的版本会保留。它安装到 \`/Applications\`；如果你的账户不能修改 \`/Applications\`，则安装到 \`~/Applications\`。\n\n如果要手动安装，请先从菜单栏图标退出 Muse4AI，再把旧的 Muse4AI.app 移到废纸篓。不要将新应用包合并到旧包中。数据位于应用外，不会丢失。然后从解压后的文件夹运行下面的命令。`,
        },
        code: { lang: "bash", text: `apps="/Applications"
[ -w "$apps" ] || apps="$HOME/Applications"
mkdir -p "$apps"
[ ! -e "$apps/Muse4AI.app" ] || { echo "Move the old app to Trash first"; exit 1; }
ditto Muse4AI.app "$apps/Muse4AI.app"
xattr -cr "$apps/Muse4AI.app"
codesign --force --deep --sign - "$apps/Muse4AI.app"` },
      },
      {
        title: { en: "Allow the keychain question", vi: "Cho phép khi macOS hỏi về chuỗi khoá", zh: "允许钥匙串询问" },
        body: {
          en: `Proxy passwords, the tunnel token and signing keys are encrypted with the macOS keychain, in an item named “Muse4AI Safe Storage”. After you install a build, macOS may ask once for your login password so ${FACTS.productName} can read that item: choose **Always Allow**. The question comes back after each update, because a signature made on your Mac is different for every build.`,
          vi: `Mật khẩu proxy, token đường hầm và khoá ký được mã hoá bằng chuỗi khoá (Keychain) của macOS, trong mục tên “Muse4AI Safe Storage”. Sau khi cài một bản, macOS có thể hỏi mật khẩu đăng nhập máy một lần để ${FACTS.productName} đọc được mục đó: chọn **Luôn cho phép**. Câu hỏi này trở lại sau mỗi lần cập nhật, vì chữ ký tạo trên máy bạn khác nhau ở mỗi bản.`,
          zh: `代理密码、隧道令牌和签名密钥使用 macOS 钥匙串加密，保存在名为“Muse4AI Safe Storage”的条目中。安装一个构建后，macOS 可能会询问一次你的登录密码，以便 ${FACTS.productName} 读取该条目：请选择 **始终允许**。每次更新后都会再次询问，因为在你的 Mac 上生成的签名每个构建都不同。`,
        },
      },
      {
        title: { en: "Add a Muse account", vi: "Thêm một tài khoản Muse", zh: "添加 Muse 账号" },
        body: {
          en: "From here on the app works as it does on Windows. Open **Accounts › Add account** and sign in to Muse in the window that opens; the steps are in [Add a Muse account](/docs/add-muse-account). The screenshot shows the dialog as it looks in the app.",
          vi: "Từ bước này app chạy giống như trên Windows. Mở **Tài khoản › Thêm tài khoản** rồi đăng nhập Muse trong cửa sổ app mở ra; các bước có ở bài [Thêm tài khoản Muse](/docs/add-muse-account). Ảnh chụp cho thấy hộp thoại đúng như trong app.",
          zh: "从这一步开始，应用的用法与 Windows 上相同。打开 **账号 › 添加账号**，在打开的窗口中登录 Muse；具体步骤见 [添加 Muse 账号](/docs/add-muse-account)。截图显示的是应用中该对话框的样子。",
        },
        shot: "accounts-add",
      },
      {
        title: { en: "Use the command line", vi: "Dùng dòng lệnh", zh: "使用命令行" },
        body: {
          en: `The \`muse4ai\` command is inside the app, at \`${MAC.cli}\`. To type just \`muse4ai\`, link it into a folder on your PATH; macOS asks for your password. Turn on **Settings › API & agent** first, then check it with \`muse4ai status\`. If installed in \`~/Applications\`, use that app instead; the commands below find either location.`,
          vi: `Lệnh \`muse4ai\` nằm bên trong app, tại \`${MAC.cli}\`. Để chỉ cần gõ \`muse4ai\`, hãy liên kết nó vào một thư mục có trong PATH; macOS sẽ hỏi mật khẩu của bạn. Bật **Cài đặt › API & agent** trước, rồi thử bằng \`muse4ai status\`. Nếu cài vào \`~/Applications\`, dùng app ở đó; các lệnh bên dưới tìm cả hai chỗ.`,
          zh: `\`muse4ai\` 命令位于应用内部：\`${MAC.cli}\`。要只输入 \`muse4ai\`，请把它链接到 PATH 中的某个文件夹；macOS 会要求输入你的密码。先打开 **设置 › API 与 Agent**，然后用 \`muse4ai status\` 检查。如果安装到了 \`~/Applications\`，请使用那里的应用；下面的命令会查找这两个位置。`,
        },
        code: { lang: "bash", text: `app="/Applications/Muse4AI.app"
[ -d "$app" ] || app="$HOME/Applications/Muse4AI.app"
sudo mkdir -p /usr/local/bin
sudo ln -sf "$app/Contents/Resources/cli/muse4ai" /usr/local/bin/muse4ai
muse4ai status` },
      },
      {
        title: { en: "Update, remove and find your data", vi: "Cập nhật, gỡ và tìm dữ liệu", zh: "更新、卸载并找到你的数据" },
        body: {
          en: `**Settings › About** shows “experimental macOS build, not signed” and tells you when a newer version is out; on a Mac the app does not install it by itself. To update, download the new zip and run its \`${MAC.installer}\` the same way.\n\nTo remove the app, quit it from its menu bar icon (**Exit**) and move \`Muse4AI.app\` to the Trash. Your data is outside the app and stays: \`${MAC.dataDir}\` holds the store, logs, employees and the browser profiles of your Muse accounts.\n\nClosing the window leaves the app running in the menu bar.`,
          vi: `**Cài đặt › Giới thiệu** ghi “bản macOS thử nghiệm, chưa ký số” và báo khi có phiên bản mới; trên Mac app không tự cài bản mới. Muốn cập nhật, tải gói zip mới rồi chạy \`${MAC.installer}\` của gói đó theo đúng cách trên.\n\nMuốn gỡ app, thoát app từ biểu tượng trên thanh menu (**Thoát**) rồi kéo \`Muse4AI.app\` vào Thùng rác. Dữ liệu nằm ngoài app và được giữ lại: \`${MAC.dataDir}\` chứa kho dữ liệu, nhật ký, nhân viên và hồ sơ trình duyệt của các tài khoản Muse.\n\nĐóng cửa sổ thì app vẫn chạy trên thanh menu.`,
          zh: `**设置 › 关于** 会显示“macOS 实验版，未签名”，并在有新版本时告诉你；在 Mac 上应用不会自行安装它。要更新，请下载新的 zip，并以同样的方式运行其中的 \`${MAC.installer}\`。\n\n要移除应用，请从菜单栏图标退出（**退出**），然后把 \`Muse4AI.app\` 移到废纸篓。你的数据在应用之外，会保留下来：\`${MAC.dataDir}\` 存放存储、日志、员工和你的 Muse 账号的浏览器配置文件。\n\n关闭窗口后应用仍在菜单栏中运行。`,
        },
      },
      {
        title: { en: "Know what is not on macOS yet", vi: "Biết những gì chưa có trên macOS", zh: "了解 macOS 上还没有的功能" },
        body: {
          en: "- **Remote access** (the tunnel) and **Domain pointing to this machine** with the built-in HTTPS: their helper programs are downloaded only for Windows and Linux. An HTTPS proxy of your own in front of `127.0.0.1:47821` works.\n- **In-app updates** are Windows-only; on a Mac you run the install script again.\n- **Open when signing in to this computer** has not been checked on a Mac.\n- Only **Apple silicon** is built and started by our tests.",
          vi: "- **Truy cập từ xa** (đường hầm) và **Tên miền trỏ về máy này** với HTTPS dựng sẵn: các chương trình trợ giúp chỉ được tải cho Windows và Linux. Một proxy HTTPS của riêng bạn đặt trước `127.0.0.1:47821` thì dùng được.\n- **Cập nhật trong app** chỉ có trên Windows; trên Mac bạn chạy lại tệp cài.\n- **Mở khi đăng nhập máy** chưa được kiểm trên Mac.\n- Chỉ bản cho **chip Apple** được dựng và mở thử trong các bài kiểm của chúng tôi.",
          zh: "- **远程访问**（隧道）以及使用内置 HTTPS 的 **指向此机器的域名**：它们的辅助程序只为 Windows 和 Linux 下载。你自己在 `127.0.0.1:47821` 前面架设的 HTTPS 代理可以使用。\n- **应用内更新** 仅限 Windows；在 Mac 上需要再次运行安装脚本。\n- **登录此电脑时打开** 尚未在 Mac 上检查过。\n- 我们的测试只构建并启动 **Apple 芯片** 版本。",
        },
      },
    ],
    success: {
      en: "Muse4AI opens from Applications, Settings › About shows the experimental macOS build label, and muse4ai status answers in Terminal.",
      vi: "Muse4AI mở được từ Applications, Cài đặt › Giới thiệu ghi nhãn bản macOS thử nghiệm, và muse4ai status trả lời trong Terminal.",
      zh: "Muse4AI 可从“应用程序”打开，“设置 › 关于”显示实验版 macOS 构建标签，并且 muse4ai status 能在“终端”中响应。",
    },
    troubleshoot: [
      {
        q: { en: "macOS says Muse4AI is damaged or cannot be opened.", vi: "macOS báo Muse4AI bị hỏng hoặc không mở được.", zh: "macOS 提示 Muse4AI 已损坏或无法打开。" },
        a: {
          en: "That is what macOS shows for a downloaded app that is not notarized. Do not open Muse4AI.app straight from the unzipped folder: run Install Muse4AI.command, which removes the download quarantine and signs the app on your Mac, or use the three commands in the install step.",
          vi: "Đó là thông báo macOS dành cho app tải về mà chưa được Apple công chứng. Đừng mở Muse4AI.app thẳng từ thư mục vừa giải nén: hãy chạy Install Muse4AI.command, tệp này gỡ dấu cách ly và ký app ngay trên máy bạn, hoặc dùng ba lệnh ở bước cài.",
          zh: "这是 macOS 对未经公证的下载应用显示的提示。不要直接从解压后的文件夹打开 Muse4AI.app：请运行 Install Muse4AI.command，它会移除下载隔离标记并在你的 Mac 上为应用签名；或使用安装步骤中的三条命令。",
        },
      },
      {
        q: { en: "I do not see Open Anyway in System Settings.", vi: "Tôi không thấy nút Vẫn mở trong Cài đặt hệ thống.", zh: "我在“系统设置”中看不到“仍要打开”。" },
        a: {
          en: "The button appears only after you tried to open the file, and macOS shows it for about an hour. Double-click Install Muse4AI.command again, close the warning, then look under Privacy & Security › Security.",
          vi: "Nút này chỉ hiện sau khi bạn đã thử mở tệp, và macOS chỉ giữ nó khoảng một giờ. Bấm đúp lại vào Install Muse4AI.command, đóng cảnh báo, rồi xem trong Quyền riêng tư & Bảo mật › Bảo mật.",
          zh: "该按钮只有在你尝试打开文件之后才会出现，并且 macOS 只显示大约一小时。再次双击 Install Muse4AI.command，关闭警告，然后在“隐私与安全性 › 安全性”下查看。",
        },
      },
      {
        q: { en: "macOS keeps asking for my password for “Muse4AI Safe Storage”.", vi: "macOS cứ hỏi mật khẩu cho “Muse4AI Safe Storage”.", zh: "macOS 一直要求输入“Muse4AI Safe Storage”的密码。" },
        a: {
          en: "Choose Always Allow instead of Allow. It is asked again after every update because the build is signed on your Mac and not with an Apple developer ID; your saved secrets are not lost.",
          vi: "Hãy chọn Luôn cho phép thay vì Cho phép. Câu hỏi lặp lại sau mỗi lần cập nhật vì bản này được ký ngay trên máy bạn, không phải bằng Apple developer ID; các bí mật đã lưu không bị mất.",
          zh: "请选择“始终允许”，而不是“允许”。每次更新后都会再次询问，因为该构建是在你的 Mac 上签名的，而不是用 Apple 开发者 ID 签名；你保存的密钥不会丢失。",
        },
      },
      {
        q: { en: "I have an Intel Mac.", vi: "Tôi dùng máy Mac chip Intel.", zh: "我用的是 Intel Mac。" },
        a: {
          en: "There is no Intel download. The source can build one with MAC_ARCH=x64 npm run package:mac in the desktop folder, but our tests have never started that build, so please tell us what you see.",
          vi: "Chưa có bản tải cho chip Intel. Mã nguồn dựng được một bản bằng lệnh MAC_ARCH=x64 npm run package:mac trong thư mục desktop, nhưng các bài kiểm của chúng tôi chưa từng mở bản đó, nên rất mong bạn báo lại điều bạn thấy.",
          zh: "没有适用于 Intel 的下载。源代码可以在 desktop 文件夹中用 MAC_ARCH=x64 npm run package:mac 构建一个，但我们的测试从未启动过该构建，所以请告诉我们你看到的情况。",
        },
      },
    ],
    related: ["install", "first-open", "cli", "privacy-and-data"],
    appRoute: "/settings/about",
    updated: "2026-12-20",
  },
];
