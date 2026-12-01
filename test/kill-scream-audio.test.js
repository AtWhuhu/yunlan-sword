import test from "node:test";
import assert from "node:assert/strict";
import { AudioMixer } from "../src/audio.js";
import { Game } from "../src/engine.js";
import { seeded } from "../src/world.js";

test("击杀普通怪、精英与 Boss 均发出 enemyDie 事件", () => {
  const g = new Game(null, seeded(88));
  g.start();
  g.enemies = [];
  const normal = g.spawn({ x: g.player.x + 80, y: g.player.y, skin: 2 });
  const elite = g.spawn({ x: g.player.x + 120, y: g.player.y, elite: true, skin: 1 });
  const boss = g.spawn({ x: g.player.x + 160, y: g.player.y, boss: true, skin: 0 });
  g.events.length = 0;

  g.kill(normal);
  g.kill(elite);
  g.kill(boss);

  const dies = g.events.filter((e) => e.type === "enemyDie");
  assert.equal(dies.length, 3);
  assert.deepEqual(
    dies.map((d) => ({ boss: d.boss, elite: d.elite, skin: d.skin })),
    [
      { boss: false, elite: false, skin: 2 },
      { boss: false, elite: true, skin: 1 },
      { boss: true, elite: false, skin: 0 },
    ],
  );
});

test("AudioMixer 对群怪同时死亡执行错峰排队、无连重声线切换、音量层次与后台取消", () => {
  let now = 1000;
  let seq = 1;
  const scheduled = [];
  const played = [];

  const mixer = new AudioMixer(
    () => {
      const audio = {
        src: "",
        volume: 1,
        loop: false,
        currentTime: 0,
        pause() {},
        play() {
          played.push({ t: now, src: audio.src, volume: audio.volume });
        },
      };
      return audio;
    },
    () => ({ sound: true, music: false }),
    "./assets/",
    {
      now: () => now,
      schedule: (fn, ms) => {
        const id = seq++;
        scheduled.push({ id, at: now + ms, delay: ms, fn, cancelled: false });
        return id;
      },
      cancel: (id) => {
        const entry = scheduled.find((s) => s.id === id);
        if (entry) entry.cancelled = true;
      },
    },
  );
  mixer.unlock();

  // 同帧击杀 8 只普通妖灵：首只立即叫，后续在 480ms 内错峰依次发声，超限溢出自动裁剪
  for (let i = 0; i < 8; i++) {
    mixer.event({ type: "enemyDie", boss: false, elite: false, skin: i % 4 });
  }
  assert.equal(played.length, 1, "首杀应当立即惨叫");
  assert.ok(scheduled.length >= 3 && scheduled.length <= 6, `错峰队列应有序控制，实际=${scheduled.length}`);
  for (const job of scheduled) {
    assert.ok(job.delay > 0 && job.delay <= 480, `错峰延迟应在 1~480ms，实际=${job.delay}`);
  }

  // 推进时间依次触发所有排队的惨叫
  for (const job of scheduled) {
    now = job.at;
    job.fn();
  }
  assert.equal(played.length, 1 + scheduled.length);

  // 相邻两声惨叫绝不重复同一声线文件，且覆盖多种惨叫素材
  const variants = played.map((p) => p.src.replace("./assets/", ""));
  assert.ok(new Set(variants).size >= 3, `应切换多种妖物惨叫声线，实际=${variants}`);
  for (let i = 1; i < variants.length; i++) {
    assert.notEqual(variants[i], variants[i - 1], "相邻两声惨叫不应重复同一音色");
  }
  // 后排错峰音量应略有起伏递减
  assert.ok(played.at(-1).volume <= played[0].volume);

  // 精英与 Boss 击杀走 sfx-die-boss.mp3 且 Boss 不受防抖吞音
  played.length = 0;
  mixer.event({ type: "enemyDie", boss: false, elite: true, skin: 0 });
  mixer.event({ type: "enemyDie", boss: true, elite: false, skin: 0 });
  assert.equal(played.length, 2);
  assert.ok(played.every((p) => p.src.endsWith("sfx-die-boss.mp3")));
  assert.ok(played[1].volume > played[0].volume);

  // suspend() 应取消队列中所有未触发的惨叫
  scheduled.length = 0;
  now = 5000;
  for (let i = 0; i < 5; i++) {
    mixer.event({ type: "enemyDie", boss: false, elite: false, skin: i });
  }
  assert.ok(scheduled.length >= 2);
  mixer.suspend();
  assert.ok(scheduled.every((s) => s.cancelled), "切后台应取消所有排队的惨叫定时器");
});
