# Kế hoạch chuyển Stacki sang Flow Builder

Chuẩn bị fork để custom bằng cách tách Desktop và Studio thành hai app trong pnpm monorepo. Hai app dùng package chung cho model, editor và UI. Sau khi cả hai build ổn định, chuyển UI sang StyleX và thêm khả năng chỉnh StyleX trong website.

## Cấu trúc đích

```text
flow-builder/
├── apps/
│   ├── desktop/
│   │   ├── electron/
│   │   ├── shared/          # Contract hiện tại trước khi chuyển vào packages/core
│   │   ├── src/
│   │   ├── scripts/
│   │   ├── test/
│   │   └── resources/
│   └── studio/
│       ├── src/
│       └── cloudflare/
├── packages/
│   ├── core/
│   ├── editor/
│   ├── ui/
│   └── create-stacki/      # Package @flow-builder/create-flow-builder
├── docs/
└── pnpm-workspace.yaml
```

| Thành phần | Trách nhiệm |
| --- | --- |
| `apps/desktop` | Electron main, preload, renderer shell, IPC, filesystem, preview cục bộ và bộ cài. |
| `apps/studio` | Web shell, auth, collaboration, cloud storage, preview và publish. |
| `@flow-builder/core` | Model trang, parser thuần, yêu cầu chỉnh sửa và contract dùng chung. |
| `@flow-builder/editor` | Canvas, Navigator và inspector theo từng feature. App truyền adapter đọc/ghi vào editor. |
| `@flow-builder/ui` | React primitive, theme và design token dùng chung. |
| `packages/create-stacki` | CLI `create-flow-builder` và quy trình cài Studio vào một project Astro độc lập. |

- Giữ cấu trúc bên trong các root chính như `electron/`, `src/`, `resources/` và `cloudflare/` khi chuyển app. Chuyển từng module từ `shared/` và các feature hiện tại vào package tương ứng.
- App dùng các package qua `workspace:*` và public exports. `core` giữ logic độc lập với Electron, trình duyệt và Cloudflare. `editor` dùng `core` và `ui`, còn mỗi app sở hữu adapter của mình.
- Tách theo feature và giữ quy ước test phản chiếu thư mục feature của repo. Dùng ranh giới import hiện có để quyết định một module thuộc app hay package. [Phân lớp hiện tại](engineering-plan.md) · [Contract của editor và host](contracts.md)

## 1. Tách định danh và đường phát hành

- [x] Đổi thương hiệu hiển thị sang **Flow Builder**, tên package dùng scope `@flow-builder`. Kiểm tra tên CLI, bộ cài, màn hình About, tài liệu và thông báo.
- [x] Rà bundle ID, updater feed, GitHub release, npm publish, catalog Studio, marketplace và telemetry. Desktop updater và Studio catalog dùng releases của `anhdd-kuro/flow-builder`. Workflow phát hành của upstream được khóa theo repo, còn fork build được artifact cục bộ. Marketplace và GitHub connection broker vẫn dùng tích hợp Stacki. Desktop đã ngắt gửi usage count.
- [x] Lập danh sách contract mà project và app bên ngoài dùng. Giữ tương thích với metadata `.stacki/`, link và MCP resource `stacki://`, lệnh `stacki`, SDK `window.stacki`, route `__stacki/ui.js`, custom element `<stacki-*>`, thuộc tính `data-stacki-*` và scope `.stacki-ui`. Thêm alias CLI `flow-builder` và `create-flow-builder`. Giữ thông báo bản quyền, giấy phép MIT và attribution.
- [x] Thay điều kiện nhận diện dựa trên tên root package trong `apps/studio/scripts/assemble.ts` bằng marker workspace. Khi có marker, thiếu source phải báo lỗi. Chế độ cài độc lập dùng vendor đi kèm artifact. Test kiểm tra workspace sạch, workspace có vendor cũ và bản cài độc lập.

**Tiêu chí hoàn tất.** Desktop và Studio hiển thị thương hiệu mới, project mẫu có metadata cũ vẫn mở được, và cấu hình phát hành chỉ tới đích thuộc fork. [Định danh và updater](../apps/desktop/package.json) · [Điều kiện assemble](../apps/studio/scripts/assemble.ts) · [Deep link](deep-links.md)

## 2. Chuyển sang pnpm workspace

- [x] Cập nhật đường dẫn trong ESLint, TypeScript, hook, các script kiểm tra và test discovery theo cấu trúc mới. Giữ các lệnh kiểm tra ở workspace root và chuyển tiếp tới app tương ứng.
- [x] Tạo `pnpm-workspace.yaml` cho `apps/*` và `packages/*`, pin pnpm 12.14.0, khai báo dependency trực tiếp và dùng một lockfile cho workspace. Dùng isolated linker và khai báo rõ các lifecycle script mà dependency cần chạy.
- [x] Chuyển Desktop và Studio vào `apps/`. Cập nhật root scripts, CI, TypeScript project paths, cách `assemble.ts` tìm source root và các đường dẫn dùng trong build, release, Docker và test fixtures.
- [x] Cập nhật kiểm tra lockfile và release preflight. Kiểm tra `node-pty` và Sharp trong bản Electron macOS dùng pnpm collector. Duy trì manifest và npm lockfile riêng cho bản Studio phát hành.

Desktop giữ `shared/`, `scripts/` và `test/` bên trong `apps/desktop/` để giữ ranh giới của build và rút ngắn việc đổi đường dẫn import. Các lệnh từ workspace root chuyển tiếp xuống app. Studio dùng lockfile pnpm của workspace khi phát triển và giữ lockfile npm trong artifact cài độc lập.

**Tiêu chí hoàn tất.** Checkout sạch chạy được `pnpm install --frozen-lockfile`, build cả hai app và chạy CI. Bản Electron đã đóng gói mở được và chạy đường dẫn dùng native dependency. Release JSON của Studio có npm lockfile riêng, manifest cài độc lập không chứa `workspace:*`, và CLI cài được release đó vào một repo Astro ngoài workspace. Kiểm tra thêm bản Docker build từ artifact đã cài. [Script Desktop](../apps/desktop/package.json) · [Dockerfile Studio](../apps/studio/Dockerfile) · [Danh sách file phát hành](../apps/studio/scripts/releaseFiles.ts)

Đã kiểm tra cài đặt từ cây source sạch, build hai app, mở bản Electron macOS arm64, chạy terminal qua native PTY và encode WebP bằng Sharp trong artifact. CLI đã cài Studio từ release JSON vào một project Astro độc lập và Docker đã build từ bản cài đó. Studio qua 1.222 test. Desktop qua 1.980/1.989 suite trong lượt chạy rộng, 9 suite còn lại đều qua khi chạy lại sau khi sửa hoặc cô lập môi trường. GitHub Actions và bản Electron Windows/Linux cần xác nhận trên runner tương ứng.

## 3. Chuyển module chung vào package

- [x] Đặt page model và contract thuần trong `core`. Desktop dùng public subpath `@flow-builder/core/page`; Studio nối cùng entry point qua package import `#flow-builder/core/page`. Các đường dẫn nội bộ Desktop còn được dùng làm re-export trỏ về cùng implementation.
- [x] Đưa luồng ghi và sắp hàng stylesheet của Style Panel vào `editor`. Desktop ghi qua IPC và filesystem. Studio ghi qua HTTP và draft. Mỗi host kiểm tra snapshot trước khi ghi, cập nhật lịch sử undo/redo và giữ quyền ghi tại ranh giới của app.
- [x] Đưa Segmented Control, CSS, indicator và tooltip vào `ui`. React và ReactDOM do app cung cấp. Test bundle xác nhận một bản React và CSS của component.
- [x] Assemble của Studio lấy source từ `packages/*`. Studio dùng chung đường dẫn resolve trong workspace và bản cài độc lập để các module dùng chung không bị tách thành hai instance. Artifact mang source và npm lockfile để build trong repo khách.
- [x] Stage bản CJS của `core` cạnh `dist/electron` và khai báo rõ trong Electron Builder. Bản macOS arm64 đã nạp module và đánh dấu trang Astro thật trong process Node của preview.

**Tiêu chí hoàn tất.** Hai app dùng cùng implementation cho feature đã chuyển. Test chạy qua public exports và adapter của từng app. Release JSON giữ được quy trình cài độc lập ở giai đoạn 2 và nằm trong giới hạn số file và byte của Studio. Bản Electron đóng gói chạy được preview server và parser worker trên macOS, Windows và Linux. [Cách Studio dùng source chung](../README.md#shared-studio-source) · [Đóng gói Studio](../apps/studio/scripts/releaseBundle.ts) · [Cấu hình ASAR](../apps/desktop/package.json)

Đã kiểm chứng preview bằng Node và tiến trình code intelligence với một trang Astro thật trên bản Electron macOS arm64. Studio qua 1.222 test; 16 suite Desktop liên quan qua gate theo phạm vi. Release Studio có 2.934 file, khoảng 31,2 MB, đã cài qua CLI vào project Astro độc lập và build Docker thành công. Bản Electron Windows/Linux và GitHub Actions cần xác nhận trên runner tương ứng.

### Kiểm tra từ review đầu Phase 3

- Preview của Desktop nạp một số module bằng Node bên ngoài Electron. Trên macOS arm64, module CJS mẫu dưới `dist/node_modules` được nạp thành công bằng cả Node và Electron khi khai báo đường dẫn rõ trong `files` và `asarUnpack`. Khai báo `typesVersions` của package mẫu cũng phân giải được subpath với cấu hình TypeScript hiện tại. Khi tách `core`, chạy lại kiểm tra với module thật qua preview. [Đường dẫn runtime](../apps/desktop/electron/lib/runtimePaths.ts)
- Bản Studio độc lập phải build từ nội dung release JSON và npm lockfile đi kèm. Khi chuyển file khỏi inventory cũ, kiểm tra bản release vẫn nằm trong giới hạn của client và bundle server có thể nạp mọi module sau khi cài vào project Astro bên ngoài workspace. [Assemble](../apps/studio/scripts/assemble.ts) · [Build Studio](../apps/studio/scripts/build.ts) · [Giới hạn release](../apps/studio/test/releaseSize.test.ts)
- Package mới phải được TypeScript, ESLint và các gate kiểm tra trước khi chuyển consumer. Khi tách luồng ghi CSS, dùng cùng một module state trong mỗi app để selection và undo luôn thuộc đúng host.
- Desktop đã chuyển snapshot của Style Panel sang trường IPC `expected`. Test đi qua adapter và bộ ghi file thực, xác nhận panel giữ nguyên thay đổi trên đĩa khi snapshot đã cũ. [Adapter Desktop](../apps/desktop/src/ipc/editorEnvironment.ts) · [Test xung đột ghi](../apps/desktop/test/renderer/style/styleWriteConflict.test.js)

### Context từ repo cho bước tách package

- **Studio đang dùng ba cơ chế để thay host.** Inventory hiện liệt kê 3.322 đường dẫn, 8 file adapter thay thế, 25 đường dẫn được sinh thành re-export và 15 import bị viết lại trong 12 file. Ví dụ, `src/ipc/editorEnvironment.ts` gọi `window.avb` ở Desktop, còn bản Studio re-export transport HTTP. Các edit request của Desktop cũng được viết lại import sang `documentHost` của Studio. Khi chuyển một feature, lần theo cả inventory và nhánh chạy thực tế để đưa đúng adapter về app. Giữ các mục inventory của những feature còn dùng cơ chế cũ. [Inventory assemble](../apps/studio/scripts/shared-source.json) · [Adapter browser](../apps/studio/adapters/src/ipc/editorEnvironment.ts) · [Host document Studio](../apps/studio/src/features/source/documentHost.ts)
- **Style Panel có cả host truyền qua props lẫn phụ thuộc ngầm.** `AppPanes` và `StyleSettings` đã truyền callback chọn node, chỉnh CSS và undo, nhưng panel ghi selection vào state cấp module qua `setHost`. Studio `Editor` cũng cập nhật state này. Ngoài ra, `projectResources` lấy asset, CSS variable và stylesheet qua nhiều bridge. Khi tách package, lấy hai call site làm điểm ghép, đưa các capability feature thực sự dùng vào adapter, rồi bỏ các import ngược về app ở các đường đã chuyển. Giữ cách phân xử quyền, ghi theo phiên bản tài liệu và undo trong host tương ứng. [Desktop](../apps/desktop/src/app/shell/AppPanes.tsx) · [Studio](../apps/studio/src/features/settings/StyleSettings.tsx) · [Style host](../apps/desktop/src/features/style/model/host.ts) · [Tài nguyên của Style](../apps/desktop/src/features/style/model/projectResources.ts)
- **Có vòng phụ thuộc cục bộ cần xử lý ở app sở hữu.** `projectServer` gọi `projectPageTitles`, rồi `projectPageTitles` import `readSource` từ `projectServer`. `sourceOperations` gọi hai module insert, cả hai lại import `insertFragment` từ `sourceOperations`. Nếu một lát cắt cần các phần này, đặt phần đọc source hoặc primitive chèn vào module thấp hơn ngay trong feature. Chuyển sang package chung khi có consumer thật ở cả hai app. [Vòng Project](../apps/studio/src/features/project/projectPageTitles.ts) · [Vòng Source](../apps/studio/src/features/source/sourceOperations.ts) · [Các vòng trong audit trước](engineering-plan.md#32-structure)

**Thứ tự lát cắt đề xuất**

1. Mở `@flow-builder/core/page` bằng page model và parser thuần, bắt đầu với `parsePageTree` cùng kiểu và validator trên đường chạy của nó. Đổi cả hai consumer trong cùng PR. Để transport IPC, parser đọc đĩa và worker ở app trong lát cắt này. [Page model](../packages/core/src/page/pageNode.ts)
2. Mở `@flow-builder/ui/segmented-control` với component, indicator, tooltip và CSS mà nó trực tiếp dùng. Khai báo React và ReactDOM là peer dependencies. Kiểm chứng build của cả hai app trước khi chuyển style sang StyleX. [SegmentedControl](../packages/ui/src/SegmentedControl.tsx)
3. Mở `@flow-builder/editor/style` theo luồng chỉnh một CSS rule hiện hữu trong stylesheet. Nối Desktop vào preload và ghi file, nối Studio vào HTTP draft với giá trị gốc để phát hiện sửa đồng thời. Xác minh chọn đúng node, đổi giá trị, cập nhật preview, undo/redo và từ chối ghi khi source đã đổi. Sau đó mới chuyển inline style, khối `<style>` trong Astro và panel variable liên quan. [Test ghi Style](../apps/desktop/test/renderer/style/styleWrites.test.js) · [Test ghi đồng thời của Studio](../apps/studio/test/styleTransport.test.ts)

Phạm vi khảo sát là các import và re-export tương đối tĩnh ở `src/`, `shared/`, `electron/` và `studio/src/`, kết hợp đọc inventory và các call site trên. Khi triển khai, đo lại đồ thị sau assemble để tính các import được thay host, alias và đường nạp động.

## 4. Chuyển UI của Flow Builder sang StyleX

- [x] Dùng `SegmentedControl` làm pilot cho Desktop và Studio. Vite xử lý source để hỗ trợ Fast Refresh, Studio xử lý source sau assemble, và package xuất JS cùng CSS đã biên dịch cho các trình bundle không gắn plugin.
- [x] Kiểm tra theme token, hover, focus, disabled và layout fill/hug của pilot. Giữ CSS dùng chung cho reset và các quy tắc nút cần cùng tầng cascade với stylesheet toàn cục.
- [x] Giữ class hook của `SegmentedControl` để các feature CSS và test hiện có tiếp tục hoạt động. App UI Kit dùng `SegmentedTabs`. Kiểm tra `@scope (.stacki-ui)` trong một host có stylesheet riêng.

StyleX cung cấp kiểu cho khai báo style và ghép variant của component dùng chung. Mỗi app vẫn dùng token CSS của editor khi render control. CSS sinh từ StyleX nằm trong layer để các feature như Props có thể tùy chỉnh layout và màu bằng selector hiện có. Dùng lại các kiểm tra này khi chuyển component tiếp theo.

[Skill Flow Builder StyleX](../.agents/skills/flow-builder-stylex/SKILL.md) lưu quy trình và nghiên cứu cho các build target của repo.

**Tiêu chí hoàn tất.** Component pilot hiển thị và hoạt động nhất quán ở cả hai app. CSS sinh ra được nạp ở dev và production. App UI Kit tiếp tục hoạt động với contract public hiện tại. [Vite Desktop](../apps/desktop/vite.config.mjs) · [Build Studio](../apps/studio/scripts/build.ts) · [Build App UI Kit](../apps/desktop/scripts/build/appUiKit.mts)

## 5. Thêm StyleX vào luồng chỉnh sửa website

- [x] Chứng minh hai card trong một React island có thể được chọn riêng dù dùng cùng class StyleX. Canvas giữ ID Astro cho cây trang và gửi thêm marker, thứ tự instance và padding đo ở phần tử được bấm. [Fixture Astro](../apps/studio/test/fixtures/stylex-island/src/pages/index.astro)
- [x] Dùng chung contract marker và span nguồn StyleX trong `core`. TypeScript AST xác minh cách JSX dùng variant và xác định đúng literal của `padding`. Desktop chạy parser trong main process và Studio dùng parser từ source đã assemble. [Contract](../packages/core/src/style/source.ts) · [Resolver](../apps/desktop/shared/properties/stylexLiteral.ts)
- [x] Chọn card dùng `styles.compact`, đổi `padding` từ 8 lên 12 và undo trên Desktop và Studio. Chỉ literal của variant đã chọn đổi. Panel báo thay đổi được áp dụng cho mọi instance dùng variant. [Panel](../apps/desktop/src/features/style/embed/StylexSelectionPanel.tsx)
- [x] Dùng quyền ghi và kiểm tra phiên bản của host cho cả save và undo. Khi không xác minh được nguồn, panel hiển thị padding đang render ở chế độ chỉ đọc.

Pilot dùng marker tĩnh `data-flow-builder-stylex="src/components/Cards.tsx#styles.compact"` trên JSX cùng file với `stylex.create()`. Element dùng một spread `stylex.props(styles.compact)` rõ ràng. Flow Builder kiểm tra đường dẫn module của island trong Astro dev và chỉ cho ghi khi giá trị render khớp literal số. Binding StyleX đã export và variant có padding longhand hiện ở chế độ chỉ đọc. StyleX trong markup hoặc frontmatter `.astro` cần một parser và mapping riêng vì compile qua Astro. Token, breakpoint, import style và override theo instance nằm ngoài pilot.

**Tiêu chí hoàn tất.** Diff ghi đúng file và khai báo StyleX đã chọn, undo khôi phục được giá trị cũ, và project dùng CSS vẫn chỉnh được qua luồng hiện tại. [Luồng ghi CSS](../apps/desktop/src/features/style/embed/useEditorRuleEdits.ts) · [Kiểm tra quyền Studio](../apps/studio/src/features/roles/serverAccess.ts)

## Đồng bộ upstream sau refactor

Skill `sync-upstream` chứa quy trình, dữ liệu mapping và công cụ dry-run. Cập nhật dữ liệu mapping cùng mỗi lần di chuyển hoặc tách code có nguồn gốc upstream. [Skill sync-upstream](../.agents/skills/sync-upstream/SKILL.md)

- `paths.json` ghi đường dẫn upstream sang đường dẫn Flow Builder. Bắt đầu từ các root như `studio/` sang `apps/studio/` và `electron/` sang `apps/desktop/electron/`. Rule theo file ưu tiên hơn rule theo thư mục. Ví dụ `shared/page/pageNode.ts` sang `packages/core/src/page/pageNode.ts`, và `src/ui/SegmentedControl.tsx` sang `packages/ui/src/SegmentedControl.tsx`. `packageSources` trong inventory Studio cung cấp các ứng viên cần đối chiếu với Git. [Inventory Studio](../apps/studio/scripts/shared-source.json)
- `redirects.json` ghi export đã tách sang module khác. `rewrites.json` ghi các phần đã thay implementation hoặc chia cho nhiều nơi, như UI StyleX, manifest workspace và các adapter theo host. Port thay đổi vào source gốc của fork rồi chạy assemble để sinh lại `vendor/` của Studio. [Assemble Studio](../apps/studio/scripts/assemble.ts)
- Tái sử dụng phần lập kế hoạch di chuyển và viết lại import từ `moveSourcesPlan.mts` nếu phù hợp. `moveSources.json` hiện là manifest tạm cho từng lần move. Skill cần mapping lâu dài để lần sync sau có thể chạy lại với cùng dữ liệu. [Planner hiện tại](../apps/desktop/scripts/move/moveSourcesPlan.mts)
- Chốt commit upstream đã đồng bộ gần nhất. Dry-run áp cùng mapping lên danh sách file của commit đó và tip upstream, rồi tạo danh sách thay đổi cần port gồm cả file thêm, đổi tên và xoá. Báo rõ file chưa có đích, đích bị trùng, file đã sửa trong fork và các mục cần chỉnh tay. Sau khi port, chạy kiểm tra Desktop, Studio và artifact cài độc lập.

## Mốc bàn giao đầu tiên

`apps/desktop` và `apps/studio` cùng dùng `@flow-builder/core`, build từ checkout sạch và cài được Studio vào một repo Astro độc lập. Dùng mốc này để nghiệm thu nền monorepo trước khi chuyển hàng loạt component sang StyleX.

Với từng PR triển khai, chạy kiểm tra thay đổi và các suite liên quan. Với PR chạm install, build hoặc packaging, xác minh thêm từ checkout sạch và artifact thật.
