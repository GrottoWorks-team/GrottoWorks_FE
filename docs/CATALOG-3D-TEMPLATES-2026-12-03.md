# Catalog 3D & template công trình (03/12/2026)

Ghi lại: (1) chuẩn model 3D của hệ thống, (2) kết quả **rà soát toàn bộ** bộ model trong `Models/`
(mọi định dạng), (3) danh mục **76 asset** và tình trạng ánh xạ, (4) **template công trình nhiều lớp**
(hang đá, cây thông) và cách áp vào khu vực.

> Công cụ: `SeedingData/seed-asset-catalog.mjs`, `SeedingData/seed-demo-templates.mjs`,
> `SeedingData/templates/{asset-catalog,scenes}.mjs`, `SeedingData/tools/{merge-glb,prepare-asset-glb,asset-seed}.mjs`.

## 1. Chuẩn model của hệ thống

| Quy tắc | Chi tiết |
| --- | --- |
| Định dạng | catalog chỉ nhận **`.glb`**; form admin còn nhận `.obj` (+`.mtl`+texture) rồi tự chuyển sang `.glb`. **STL/DAE/FBX phải chuyển trước** (script seed làm việc này). |
| Nén | **Không** Draco / Meshopt / KTX2 — loader web + mobile không có decoder. |
| Đơn vị | mét, trục Y hướng lên. |
| Gốc toạ độ | **tâm đáy** (đáy trên Y = 0, cân X/Z) để `anchorBottom` không phải bù. |
| Kích thước | khai `realWidthM/HeightM/DepthM`; trình dựng **scale về đúng** số này → script **đo lại từ file**. |
| Dung lượng | ≤ 100 MB (file service); > 12 MB cảnh báo nặng cho app TNV. |

## 2. Rà soát toàn bộ `Models/` (mọi định dạng)

| Thư mục | Số model | Ghi chú |
| --- | ---: | --- |
| `GLTF format/` | 329 `.glb` | Kenney Nature Kit — dùng trực tiếp |
| `DAE format/` | 329 `.dae` | **cùng bộ tên** với GLTF → chuyển định dạng không thêm nội dung |
| `FBX format/` | 329 `.fbx` | cùng bộ tên |
| `STL format/` | 329 `.stl` | cùng bộ tên (STL không có màu) |
| `OBJ format/` | 329 `.obj` + 329 `.mtl` + **17 file riêng** | 17 file này **chỉ có ở đây**, quan trọng nhất |

**17 file riêng của `OBJ format/`** (đã dùng):

| File | Loại | Dùng cho |
| --- | --- | --- |
| `WallsA.stl` (12,1 MB) | STL | `stone-wall` — tường đá (giảm còn 22.772 tam giác / 386 KB) |
| `WallsB.stl` (13,6 MB) | STL | `rock-wall` — vách đá (28.068 tam giác / 475 KB) |
| `Ane.stl` (3,5 MB) | STL | `nativity-donkey` — lừa |
| `Gabriel.stl` (31,9 MB) | STL | `angel-statue` — thiên thần |
| `Jesus.stl`, `Marie.stl`, `Joseph.stl`, `King01-03.stl`, `Mouton.stl` | STL | Chúa Hài Đồng, Đức Mẹ, Thánh Giuse, Ba Vua, cừu |
| `RoofA.stl`, `RoofB.stl` | STL | `thatch-roof`, `wooden-roof-panel` (tấm phẳng, đơn vị mm) |
| `edison-bulb-string-lights.glb` | **glb, không nén, không texture** | `string-lights` (2,82 m, 6.970 tam giác) |
| `star-tree-topper-v1-lod2.glb` | glb **meshopt + KTX2** | `lighted-star` — **bị chặn** (xem §5) |
| `glass-/glitter-christmas-bauble-v1-lod2.glb` | glb **meshopt + KTX2** | quả cầu — chưa dùng được |

Chuyển đổi đã làm (thuần Node, không thêm thư viện): đọc GLB (kể cả file nén meshopt **có fallback**),
đọc binary STL, **weld đỉnh + normal mượt**, **giảm tam giác theo lưới 1,2–2 % cạnh lớn nhất**,
quy mm → m, chuẩn hoá tâm đáy, xuất `.glb` PBR không nén.

## 3. Danh mục 76 asset — tình trạng

| Nhóm | Tổng | Có model | Thiếu |
| --- | ---: | ---: | ---: |
| Kết cấu xây dựng (`structure`) | 12 | 11 | 1 (`wooden-pillar`) |
| Mái & vật liệu phủ (`cover`) | 6 | 5 | 1 (`tarpaulin`) |
| Hệ thống điện (`electrical`) | 8 | 0 | 8 |
| Đèn chiếu sáng (`lighting`) | 8 | 0 | 8 |
| Dây đèn Giáng sinh (`christmas-light`) | 8 | 1 | 7 (`lighted-star` cần export lại) |
| Tượng Công giáo (`religious-statue`) | 12 | 9 | 3 |
| Động vật hang đá (`nativity-animal`) | 5 | 2 | 3 |
| Vật dụng trang trí (`decor`) | 9 | 7 | 2 |
| Dụng cụ thi công (`tools`) | 8 | 0 | 8 |
| **Tổng** | **76** | **35** | **41** |

Ánh xạ chi tiết: `SeedingData/templates/asset-catalog.mjs` (mỗi dòng: `file`, `targetHeight`,
`decimateRatio`, `rotate`, `color`, hoặc `missing` + lý do).

## 4. Template công trình = **scene nhiều lớp** (không phải 1 file .glb)

Hệ thống định nghĩa "model công trình của khu vực" là **scene JSON** (`ConstructionScene`: `layers[]` +
`items[]`, lưu qua `PUT /api/v1/work-areas/{id}/design-scene`). Vì vậy template ở đây là **scene nhiều
lớp**, mỗi lớp là một bước thi công (đúng ví dụ nghiệp vụ trong
`grottoworks-3d-layer-builder-task-management.md`: *Nền móng → Kết cấu → Vật liệu bao phủ → Trang trí*),
mỗi item tham chiếu một asset trong catalog. **Không** gộp thành 1 khối — gộp lại thì cả công trình sẽ
nằm gọn trong một lớp và mất ý nghĩa chia lớp / gán nhiệm vụ.

| Template | Lớp | Item | Nội dung |
| --- | --- | ---: | --- |
| `hang-da-belem` (Hang đá Bê-lem) | Nền móng (6) · Kết cấu (3) · Vật liệu bao phủ (4) · Trang trí (18) | **31** | Nền 6 phiến đá; 2 vách đá + vòm; mái tranh + tấm mái + rêu phủ; máng cỏ + Hài Đồng, Đức Mẹ & Thánh Giuse hai bên, thiên thần trên vòm, Ba Vua một phía, lừa + 2 cừu phía kia, dây đèn bóng, đá, 2 cây thông nhỏ |
| `cay-thong-noel` (Cụm cây thông) | Nền móng (2) · Kết cấu (1) · Vật liệu bao phủ (1) · Trang trí (6) | **10** | 2 phiến nền; cây thông chính; lớp phủ rơm; dây đèn, cừu, bó rơm, đá |

Bố cục hang đá theo **truyền thống giáo xứ Việt Nam**: máng cỏ + Hài Đồng ở giữa, Đức Mẹ/Thánh Giuse
hai bên, thiên thần phía trên, Ba Vua một phía, lừa/cừu phía kia, đèn và cây thông trang trí.

### Áp template vào một khu vực

```bash
cd SeedingData
npm run seed:catalog                       # 35 asset (đã gồm tường đá + tượng, tất cả < 0,5 MB)
npm run seed:templates:list                # xem template: mấy lớp, item nào, cần asset nào
npm run seed:templates                     # áp "hang-da-belem" vào khu đầu tiên của mùa đang mở
npm run seed:templates -- --template=cay-thong-noel --area=<workAreaId> --force
```

- Script **kiểm trước** mọi `assetId` phải có trong catalog (published) — thiếu thì báo rõ, không ghi scene rỗng.
- `SEED_SCENE_AREA_ID`, `SEED_SCENE_FORCE=1`, `SEED_TEMPLATE` là biến môi trường tương đương.
- Sau khi áp: mở trình dựng của khu vực → thấy đúng 4 lớp, ẩn/hiện từng lớp, và gán nhiệm vụ cho lớp.
- Template cũ (bản gộp 1 khối `hang-da-belem`/`cay-thong-noel` trong catalog) đã được **deprecate**.

## 5. Việc còn lại

1. **41 asset thiếu**: nhóm điện/đèn/dây đèn/dụng cụ (kit không có) — cần bộ model khác (Kenney
   Furniture/Electronic Kit hoặc Sketchfab), nhớ export `.glb` **không nén**.
2. **Ngôi sao + 2 quả cầu**: file dùng `EXT_meshopt_compression` + `KHR_texture_basisu`; hình ngôi sao là
   **2 mặt phẳng + texture KTX2 alpha** → thiếu decoder KTX2 thì chỉ còn 2 tấm đặc. Cần export lại kèm
   texture PNG/JPEG (Blender: glTF Binary, bỏ Draco/Meshopt) → thả vào `Models/OBJ format/` rồi chạy lại
   `npm run seed:catalog` + `npm run seed:templates`.
3. **Thumbnail** catalog đang trống — nên render ảnh xem trước cho 35 asset.
4. **Màu kit**: Kenney dùng palette stylized; muốn hang đá "thật" hơn thì thêm `color` override theo entry.
