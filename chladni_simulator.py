#!/usr/bin/env python3
"""
Визуализация фигур Хладни — симуляция песка на вибрирующей пластине.

Фигуры Хладни — это узоры, образующиеся на колеблющейся пластине,
покрытой тонким слоем песка. Песчинки собираются на узловых линиях —
местах с нулевой амплитудой колебаний.

Запуск:
    pip install numpy pygame
    python chladni_simulator.py

Управление:
    1-8     — выбор режима n
    Q/W     — увеличение/уменьшение режима m
    SPACE   — пауза/продолжение
    R       — сброс песка
    C       — смена цветовой схемы
    +/-     — больше/меньше частиц
    M       — включить/выключить микрофон
    ESC     — выход
"""

import numpy as np
import pygame
import sys
import math
import time

# ============================================================
# Конфигурация
# ============================================================
WIDTH, HEIGHT = 700, 700
FPS = 60
BG_COLOR = (20, 20, 40)
PLATE_COLOR = (26, 26, 46)

# Цветовые схемы
COLOR_SCHEMES = {
    'classic': {
        'sand': [(210, 195, 170), (240, 225, 200), (190, 175, 155)],
        'name': 'Классика'
    },
    'golden': {
        'sand': [(220, 180, 50), (255, 215, 80), (200, 160, 40)],
        'name': 'Золото'
    },
    'ocean': {
        'sand': [(100, 180, 220), (140, 210, 240), (80, 160, 200)],
        'name': 'Океан'
    },
    'fire': {
        'sand': [(220, 80, 30), (255, 140, 50), (200, 60, 20)],
        'name': 'Огонь'
    },
}

SCHEME_NAMES = list(COLOR_SCHEMES.keys())


class SandParticle:
    """Частица песка на пластине."""

    def __init__(self, x, y):
        self.x = x
        self.y = y
        self.vx = np.random.uniform(-1, 1)
        self.vy = np.random.uniform(-1, 1)
        self.size = np.random.uniform(1.0, 2.5)
        self.settled = False
        self.brightness = np.random.uniform(0.6, 1.0)
        self.color_idx = np.random.randint(0, 3)


class ChladniSimulator:
    """Основной класс симулятора фигур Хладни."""

    def __init__(self):
        pygame.init()
        self.screen = pygame.display.set_mode((WIDTH + 280, HEIGHT))
        pygame.display.set_caption("🏜️ Визуализация Хладни — Симуляция песка на вибрирующей пластине")
        self.clock = pygame.time.Clock()
        self.font = pygame.font.SysFont('arial', 14)
        self.font_large = pygame.font.SysFont('arial', 20, bold=True)
        self.font_title = pygame.font.SysFont('arial', 28, bold=True)

        # Параметры симуляции
        self.n = 3  # режим n
        self.m = 2  # режим m
        self.num_particles = 10000
        self.damping = 0.94
        self.vibration_amplitude = 2.5
        self.is_paused = False
        self.scheme_idx = 0
        self.use_mic = False

        # Инициализация частиц
        self.particles = self._init_particles()

        # Для микрофона
        self.audio_data = None
        self.detected_freq = 3.0

        # FPS counter
        self.fps = 0
        self.frame_count = 0
        self.last_fps_time = time.time()

    def _init_particles(self):
        """Создаёт начальный набор частиц песка."""
        particles = []
        for _ in range(self.num_particles):
            x = np.random.uniform(10, WIDTH - 10)
            y = np.random.uniform(10, HEIGHT - 10)
            particles.append(SandParticle(x, y))
        return particles

    def chladni_field(self, x, y, n, m):
        """
        Вычисляет значение поля Хладни в точке (x, y).
        
        Формула основана на суперпозиции мод колебаний прямоугольной пластины:
        W(x,y) = cos(nπx/L)cos(mπy/W) - cos(mπx/L)cos(nπy/W)
        
        Узловые линии — места, где W(x,y) = 0.
        """
        nx = x / WIDTH
        ny = y / HEIGHT

        # Основная формула Хладни
        val = (np.cos(n * np.pi * nx) * np.cos(m * np.pi * ny) -
               np.cos(m * np.pi * nx) * np.cos(n * np.pi * ny))

        return val

    def chladni_field_complex(self, x, y, n, m):
        """Более сложная формула для реалистичных узоров."""
        nx = x / WIDTH
        ny = y / HEIGHT

        # Суперпозиция нескольких мод
        val1 = np.cos(n * np.pi * nx) * np.sin(m * np.pi * ny)
        val2 = np.sin(n * np.pi * nx) * np.cos(m * np.pi * ny)
        val3 = np.cos(n * np.pi * nx) * np.cos(m * np.pi * ny) * 0.5

        return val1 + val2 + val3

    def update_particles(self):
        """Обновляет позиции всех частиц."""
        if self.is_paused:
            return

        n = self.n
        m = self.m

        for p in self.particles:
            if not p.settled:
                # Значение поля в текущей позиции
                val = self.chladni_field_complex(p.x, p.y, n, m)
                abs_val = abs(val)

                # Градиент поля (численный)
                eps = 2.0
                val_dx = self.chladni_field_complex(p.x + eps, p.y, n, m)
                val_dy = self.chladni_field_complex(p.x, p.y + eps, n, m)

                grad_x = (val_dx - val) / eps
                grad_y = (val_dy - val) / eps

                # Сила вибрации пропорциональна амплитуде
                vibration = abs_val * self.vibration_amplitude

                # Движение к узловым линиям (против градиента)
                p.vx -= grad_x * 0.7
                p.vy -= grad_y * 0.7

                # Случайная вибрация
                p.vx += np.random.uniform(-1, 1) * vibration
                p.vy += np.random.uniform(-1, 1) * vibration

                # Затухание
                p.vx *= self.damping
                p.vy *= self.damping

                # Обновление позиции
                p.x += p.vx
                p.y += p.vy

                # Границы
                if p.x < 5:
                    p.x = 5
                    p.vx *= -0.5
                if p.x > WIDTH - 5:
                    p.x = WIDTH - 5
                    p.vx *= -0.5
                if p.y < 5:
                    p.y = 5
                    p.vy *= -0.5
                if p.y > HEIGHT - 5:
                    p.y = HEIGHT - 5
                    p.vy *= -0.5

                # Осаждение на узловых линиях
                if abs_val < 0.06 and abs(p.vx) < 0.3 and abs(p.vy) < 0.3:
                    p.settled = True
                    p.brightness = np.random.uniform(0.7, 1.0)
            else:
                # Осевшие частицы слегка вибрируют
                val = self.chladni_field_complex(p.x, p.y, n, m)
                if abs(val) > 0.15:
                    p.settled = False
                else:
                    p.x += np.random.uniform(-0.15, 0.15)
                    p.y += np.random.uniform(-0.15, 0.15)

    def draw(self):
        """Отрисовка кадра."""
        # Фон
        self.screen.fill(BG_COLOR)

        # Пластина
        plate_rect = pygame.Rect(0, 0, WIDTH, HEIGHT)
        pygame.draw.rect(self.screen, PLATE_COLOR, plate_rect)

        # Подсветка узловых линий
        surface = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
        for x in range(0, WIDTH, 8):
            for y in range(0, HEIGHT, 8):
                val = self.chladni_field(x, y, self.n, self.m)
                if abs(val) < 0.04:
                    pygame.draw.circle(surface, (60, 60, 100, 30), (x, y), 2)

        self.screen.blit(surface, (0, 0))

        # Рисуем частицы
        scheme = COLOR_SCHEMES[SCHEME_NAMES[self.scheme_idx]]
        for p in self.particles:
            base_color = scheme['sand'][p.color_idx]
            brightness = p.brightness
            alpha = 255 if p.settled else 180
            color = (
                int(base_color[0] * brightness),
                int(base_color[1] * brightness),
                int(base_color[2] * brightness),
                alpha
            )

            # Рисуем частицу
            size = max(1, int(p.size))
            if size <= 1:
                self.screen.set_at((int(p.x), int(p.y)), color[:3])
            else:
                pygame.draw.circle(self.screen, color[:3], (int(p.x), int(p.y)), size)

        # Рамка пластины
        pygame.draw.rect(self.screen, (80, 80, 120), plate_rect, 2)

        # Панель управления
        self._draw_controls()

        # FPS
        self.frame_count += 1
        elapsed = time.time() - self.last_fps_time
        if elapsed >= 1.0:
            self.fps = self.frame_count
            self.frame_count = 0
            self.last_fps_time = time.time()

        pygame.display.flip()

    def _draw_controls(self):
        """Рисует панель управления справа."""
        panel_x = WIDTH + 10
        panel_rect = pygame.Rect(WIDTH, 0, 280, HEIGHT)
        pygame.draw.rect(self.screen, (30, 30, 50), panel_rect)
        pygame.draw.line(self.screen, (60, 60, 100), (WIDTH, 0), (WIDTH, HEIGHT), 2)

        y = 20

        # Заголовок
        title = self.font_title.render("Хладни", True, (220, 200, 150))
        self.screen.blit(title, (panel_x + 10, y))
        y += 45

        # Информация
        info_lines = [
            f"Режим: ({self.n}, {self.m})",
            f"Частицы: {len(self.particles)}",
            f"Затухание: {self.damping:.2f}",
            f"Схема: {COLOR_SCHEMES[SCHEME_NAMES[self.scheme_idx]]['name']}",
            f"FPS: {self.fps}",
            f"Оседает: {sum(1 for p in self.particles if p.settled)}",
        ]

        for line in info_lines:
            text = self.font.render(line, True, (180, 180, 200))
            self.screen.blit(text, (panel_x + 10, y))
            y += 22

        y += 15
        pygame.draw.line(self.screen, (60, 60, 100), (panel_x + 5, y), (panel_x + 260, y))
        y += 15

        # Управление
        controls = [
            "Управление:",
            "  1-8    — режим n",
            "  Q/W    — режим m ±1",
            "  SPACE  — пауза",
            "  R      — сброс песка",
            "  C      — цвет. схема",
            "  +/-    — частицы ±1000",
            "  [/]    — затухание",
            "  ESC    — выход",
        ]

        for line in controls:
            color = (200, 180, 120) if line.startswith("Управление") else (150, 150, 170)
            text = self.font.render(line, True, color)
            self.screen.blit(text, (panel_x + 10, y))
            y += 20

        y += 15
        pygame.draw.line(self.screen, (60, 60, 100), (panel_x + 5, y), (panel_x + 260, y))
        y += 15

        # Пресеты
        preset_text = self.font.render("Пресеты (цифры):", True, (200, 180, 120))
        self.screen.blit(preset_text, (panel_x + 10, y))
        y += 22

        presets = [
            "1: (1,2)  2: (2,3)  3: (3,4)",
            "4: (2,5)  5: (4,5)  6: (3,7)",
            "7: (5,6)  8: (1,8)",
        ]
        for line in presets:
            text = self.font.render(line, True, (140, 140, 160))
            self.screen.blit(text, (panel_x + 10, y))
            y += 20

        y += 15
        # Статус
        status = "⏸ ПАУЗА" if self.is_paused else "▶ РАБОТАЕТ"
        status_color = (200, 80, 80) if self.is_paused else (80, 200, 80)
        text = self.font_large.render(status, True, status_color)
        self.screen.blit(text, (panel_x + 10, y))

    def handle_events(self):
        """Обработка событий."""
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                return False

            if event.type == pygame.KEYDOWN:
                if event.key == pygame.K_ESCAPE:
                    return False
                elif event.key == pygame.K_SPACE:
                    self.is_paused = not self.is_paused
                elif event.key == pygame.K_r:
                    self.particles = self._init_particles()
                elif event.key == pygame.K_c:
                    self.scheme_idx = (self.scheme_idx + 1) % len(SCHEME_NAMES)
                elif event.key == pygame.K_q:
                    self.m = max(1, self.m - 1)
                    self._unseat_particles()
                elif event.key == pygame.K_w:
                    self.m = min(8, self.m + 1)
                    self._unseat_particles()
                elif event.key == pygame.K_EQUALS or event.key == pygame.K_PLUS:
                    self.num_particles = min(30000, self.num_particles + 1000)
                    self.particles = self._init_particles()
                elif event.key == pygame.K_MINUS:
                    self.num_particles = max(1000, self.num_particles - 1000)
                    self.particles = self._init_particles()
                elif event.key == pygame.K_LEFTBRACKET:
                    self.damping = max(0.80, self.damping - 0.02)
                elif event.key == pygame.K_RIGHTBRACKET:
                    self.damping = min(0.99, self.damping + 0.02)
                # Цифровые клавиши для пресетов
                elif event.key == pygame.K_1:
                    self.n, self.m = 1, 2; self._unseat_particles()
                elif event.key == pygame.K_2:
                    self.n, self.m = 2, 3; self._unseat_particles()
                elif event.key == pygame.K_3:
                    self.n, self.m = 3, 4; self._unseat_particles()
                elif event.key == pygame.K_4:
                    self.n, self.m = 2, 5; self._unseat_particles()
                elif event.key == pygame.K_5:
                    self.n, self.m = 4, 5; self._unseat_particles()
                elif event.key == pygame.K_6:
                    self.n, self.m = 3, 7; self._unseat_particles()
                elif event.key == pygame.K_7:
                    self.n, self.m = 5, 6; self._unseat_particles()
                elif event.key == pygame.K_8:
                    self.n, self.m = 1, 8; self._unseat_particles()

        return True

    def _unseat_particles(self):
        """Сбрасывает оседание частиц при смене режима."""
        for p in self.particles:
            if np.random.random() > 0.3:
                p.settled = False
                p.vx = np.random.uniform(-1, 1)
                p.vy = np.random.uniform(-1, 1)

    def run(self):
        """Главный цикл."""
        running = True
        while running:
            running = self.handle_events()
            self.update_particles()
            self.draw()
            self.clock.tick(FPS)

        pygame.quit()
        sys.exit()


# ============================================================
# Запуск
# ============================================================
if __name__ == "__main__":
    print("=" * 60)
    print("  🏜️  Визуализация фигур Хладни")
    print("  Симуляция песка на вибрирующей пластине")
    print("=" * 60)
    print()
    print("  Управление:")
    print("    1-8    — выбор режима")
    print("    Q/W    — изменение режима m")
    print("    SPACE  — пауза")
    print("    R      — сброс песка")
    print("    C      — смена цветовой схемы")
    print("    +/-    — частицы ±1000")
    print("    ESC    — выход")
    print()
    print("  Запуск симуляции...")

    simulator = ChladniSimulator()
    simulator.run()
