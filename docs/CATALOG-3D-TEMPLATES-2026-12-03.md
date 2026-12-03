# Catalog 3D & template demo (03/12/2026)

Tài liệu này ghi lại: (1) chuẩn model 3D mà hệ thống chấp nhận, (2) danh mục **76 asset** mục tiêu và
tình trạng ánh xạ sang bộ model đã chuẩn bị trong `Models/`, (3) hai **template dựng sẵn** (hang đá
Bê-lem, cây thông Noel) và cách nạp lại chúng.

> Công cụ: `SeedingData/seed-asset-catalog.mjs`, `SeedingData/seed-demo-templates.mjs`,
> `SeedingData/templates/asset-catalog.mjs`, `SeedingData/templates/build-templates.mjs`,
> `SeedingData/tools/{merge-glb,prepare-asset-glb,asset-seed}.mjs`.

## 1. Chuẩn model của hệ thống

| Quy tắc | Chi tiết |
| --- | --- |
| Định dạng | **chỉ `.glb`** (glTF 2.0 binary). Admin có thể upload `.obj` (kèm `.mtl` + texture) và trình duyệt tự chuyển sang `.glb`; **STL không nhận** ở form → phải chuyển trước (script seed làm việc này). |
| Nén | **Không** Draco / Meshopt / KTX2 — loader web + mobile không có decoder. |
| Đơn vị | mét, trục **Y hướng lên**. |
| Gốc toạ độ | **tâm đáy** (đáy model nằm trên Y = 0, cân giữa theo X/Z) để `anchorBottom` của trình dựng không phải bù. |
| Kích thước thật | khai `realWidthM/HeightM/DepthM` trong catalog; trình dựng **scale model về đúng** các số này. Vì vậy số khai phải khớp hình học → script **đo lại từ file GLB**. |
| Kích thước file | ≤ 100 MB (file service); > 12 MB thì app TNV tải chậm (cảnh báo `MODEL_HEAVY`). |
| Màu | ưu tiên `baseColorFactor` (không texture) để nhẹ; bỏ `KHR_materials_unlit` để model có đổ sáng. |

## 2. Bộ model đã chuẩn bị (`Models/`)

- `GLTF format/` — **329 file `.glb`** (Kenney Nature Kit): đá/cliff, cây, bụi, đường, hàng rào, log, platform…
  → dùng trực tiếp.
- `OBJ format/`, `STL format/`, `DAE format/`, `FBX format/` — cùng bộ 329 file ở định dạng khác.
- Tượng Thánh Gia (binary STL, đơn vị **mm**): `Jesus` (6,7 MB), `Marie` (35 MB), `Joseph` (30 MB),
  `King01..03` (25–28 MB), `Mouton` (31 MB); mái `RoofA`/`RoofB` (tấm phẳng ~1,74 × 2,18 m).
- `star-tree-topper-v1-lod2.glb` — **ngôi sao lắp chóp cây**: file dùng `EXT_meshopt_compression` + `KHR_texture_basisu`
  (required). Chỉ đọc được hình học qua buffer fallback, nhưng **hình ngôi sao nằm ở texture KTX2 alpha trên 2 mặt
  phẳng bắt chéo** → bỏ texture thì chỉ còn 2 tấm đặc mầu đen. Hệ thống không có decoder KTX2 → **cần export lại**
  kèm texture PNG/JPEG (hoặc `.glb` không nén) để dùng được.
- `edison-bulb-string-lights.glb` — **dùng được ngay** (không extension, không texture, 6.970 tam giác):
  dây bóng Edison 2,82 × 0,57 × 0,06 m → asset `string-lights`.
- `glass-christmas-bauble-v1-lod2.glb`, `glitter-christmas-bauble-v1-lod2.glb` — quả cầu Giáng sinh, cùng vấn đề
  meshopt + KTX2 → xử lý như ngôi sao.

## 3. Danh mục 76 asset — tình trạng

| Nhóm | Tổng | Có model | Thiếu | Ghi chú |
| --- | ---: | ---: | ---: | --- |
| Kết cấu xây dựng (`structure`) | 12 | 11 | 1 | thiếu `wooden-pillar` (kit chỉ có trụ đá `statue_column`) |
| Mái & vật liệu phủ (`cover`) | 6 | 5 | 1 | thiếu `tarpaulin`; `RoofA/RoofB` phải xoay nằm ngang + quy mm→m |
| Hệ thống điện (`electrical`) | 8 | 0 | 8 | kit thiên nhiên không có |
| Đèn chiếu sáng (`lighting`) | 8 | 0 | 8 | kit thiên nhiên không có |
| Dây đèn Giáng sinh (`christmas-light`) | 8 | 1 | 7 | `string-lights` OK; `lighted-star` cần export lại (KTX2) |
| Tượng Công giáo (`religious-statue`) | 12 | 8 | 4 | 8 tượng đến từ STL nặng (chỉ nạp khi `--heavy`) |
| Động vật hang đá (`nativity-animal`) | 5 | 1 | 4 | chỉ có `Mouton` (cừu) |
| Vật dụng trang trí (`decor`) | 9 | 7 | 2 | thiếu `wooden-crate`, `christmas-wreath` |
| Dụng cụ thi công (`tools`) | 8 | 0 | 8 | kit thiên nhiên không có |
| **Tổng** | **76** | **33** | **43** | 23 asset nhẹ nạp mặc định, 8 tượng nặng nạp khi `--heavy` |

Ánh xạ chi tiết (code → file nguồn, chiều cao chuẩn hoá, ghi chú) nằm trong
`SeedingData/templates/asset-catalog.mjs` — mỗi dòng có `file`, `targetHeight`, `rotate`, `color`
hoặc `missing` kèm lý do.

## 4. Hai template dựng sẵn

| Code (assetId) | Tên | Kích thước | Nội dung | Dung lượng |
| --- | --- | --- | --- | ---: |
| `hang-da-belem` | Template hang đá Bê-lem | 5,79 × 3,20 × 3,94 m | nền đá 2×2, 2 trụ + vách sau + dầm ngang (khối cliff của kit), mái tranh `RoofA`, đá lớn/vừa/nhỏ, bó rơm, Chúa Hài Đồng trên rơm, 2 cây thông nhỏ, **dây đèn bóng Edison** vắt qua miệng hang | 3,6 MB |
| `cay-thong-noel` | Template cây thông Noel | 2,58 × 2,90 × 2,21 m | cây thông `tree_pineTallA_detailed` + đá nhỏ + bó rơm quanh gốc + **dây đèn bóng** quấn gốc | 230 KB |

Cả hai đều là **một** file `.glb` gộp từ chính các model trong `Models/` (giữ màu gốc của kit), đã
chuẩn hoá về mét + gốc tâm đáy, đăng ký catalog rồi phát hành → kéo vào trình dựng là dùng được.

### Nạp lại

```bash
cd SeedingData
npm run seed:catalog          # 23 asset nhẹ theo danh mục 76 (bỏ tượng STL nặng)
npm run seed:catalog:heavy    # thêm 9 tượng nặng (Marie/Giuse/Ba Vua/Cừu/Mary-Joseph đứng)
npm run seed:templates        # tạo 2 template
npm run seed:templates:scene  # + đẩy bố cục mẫu vào khu vực đầu tiên của mùa đang mở
npm run seed                  # toàn bộ demo (data → scope → mẫu test → catalog → template)
```

- Idempotent theo `code`: đã `PUBLISHED` thì bỏ qua, `DRAFT` thì phát hành.
- `SEED_SCENE_AREA_ID=<workAreaId>` để chỉ định khu vực nhận bố cục; `SEED_SCENE_FORCE=1` để ghi đè.
- `SEED_MODELS_DIR` để trỏ tới thư mục model khác (mặc định `../Models`).
- Script tự thử lại khi gateway trả 429 (chặn tần suất) — seed 30+ asset vẫn chạy được.

## 5. Việc còn lại (đề xuất)

1. **43 asset thiếu**: cần bổ sung model cho nhóm điện/đèn/dây đèn/dụng cụ (có thể lấy từ Kenney
   "Furniture/Electronic Kit" hoặc Sketchfab — nhớ chuyển sang `.glb` **không nén**).
2. **Export lại 3 file đang bị chặn** (ngôi sao + 2 quả cầu): mở trong Blender → Export glTF 2.0 →
   *Format: glTF Binary (.glb)*, **không** tick Draco/Meshopt, texture để PNG/JPEG → thả vào `Models/OBJ format/`
   rồi chạy `npm run seed:catalog` + `npm run seed:templates`.
2. **Tượng nặng**: `Marie/Joseph/King01-03/Mouton` 24–35 MB → nên decimate (Blender "Decimate 0.3")
   trước khi đưa vào catalog để app TNV tải nhanh (< 12 MB).
3. **Thumbnail**: catalog chưa có ảnh xem trước (`thumbnailFileId = null`) → thư viện trình dựng
   chỉ hiện tên; có thể render thumbnail bằng `gltf-transform`/Blender.
4. **Màu kit**: Kenney dùng bảng màu stylized (đất nâu, cỏ xanh ngọc). Nếu muốn hang đá "thực" hơn,
   thêm `color` override cho từng entry trong `asset-catalog.mjs` (đã hỗ trợ sẵn).
