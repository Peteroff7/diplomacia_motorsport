import os
from PIL import Image

src_path = "C:/Users/User/.gemini/antigravity/brain/c219ded7-0b7a-4f2b-9883-9310121a6c42/.user_uploaded/media_1794861664753_3a248d9b.jpg"
public_dir = os.path.abspath("public")
icons_dir = os.path.join(public_dir, "icons")

os.makedirs(icons_dir, exist_ok=True)

img = Image.open(src_path)

# O quadrado brilhante central está em torno de cx=512, cy=498
# Com half=410, recortamos bem ao redor do quadrado com sua borda neon externa
cx, cy = 512, 498
half = 410
crop_box = (cx - half, cy - half, cx + half, cy + half)
cropped = img.crop(crop_box)

print(f"Recorte efetuado: {cropped.size} a partir da bounding box {crop_box}")

# 1. icon-512.png
icon_512 = cropped.resize((512, 512), Image.Resampling.LANCZOS)
icon_512.save(os.path.join(icons_dir, "icon-512.png"), "PNG", optimize=True)
print("Gerado public/icons/icon-512.png (512x512)")

# 2. icon-192.png
icon_192 = cropped.resize((192, 192), Image.Resampling.LANCZOS)
icon_192.save(os.path.join(icons_dir, "icon-192.png"), "PNG", optimize=True)
print("Gerado public/icons/icon-192.png (192x192)")

# 3. apple-touch-icon.png (180x180 para iOS)
apple_icon = cropped.resize((180, 180), Image.Resampling.LANCZOS)
apple_icon.save(os.path.join(icons_dir, "apple-touch-icon.png"), "PNG", optimize=True)
print("Gerado public/icons/apple-touch-icon.png (180x180)")

# 4. icon-maskable-512.png
# No padrão PWA do Android, a área segura (safe area) é o círculo central de 80% (409px).
# Colocamos o quadrado recortado com 410px no centro de um fundo escuro (cor das bordas #0a0b10)
# para que nenhum recorte circular do launcher corte o quadrado ou o brilho.
maskable = Image.new("RGB", (512, 512), color=(10, 11, 16))
scaled_for_mask = cropped.resize((410, 410), Image.Resampling.LANCZOS)
maskable.paste(scaled_for_mask, (51, 51))
maskable.save(os.path.join(icons_dir, "icon-maskable-512.png"), "PNG", optimize=True)
print("Gerado public/icons/icon-maskable-512.png (512x512)")

# 5. favicon.ico (multi-resolução 16, 32, 48)
icon_32 = cropped.resize((32, 32), Image.Resampling.LANCZOS)
icon_32.save(os.path.join(public_dir, "favicon.ico"), format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])
print("Gerado public/favicon.ico")

print("Todos os ícones PWA oficiais foram gerados e atualizados com sucesso!")

