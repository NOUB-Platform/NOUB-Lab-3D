import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clampReps, clampSets, parseLocalVoiceCommand } from './voiceCommandParser';

describe('parseLocalVoiceCommand', () => {
  it('parses Arabic push-up command with Eastern digits', () => {
    const cmd = parseLocalVoiceCommand('اعمل ٦ ضغط', 'ar');
    assert.ok(cmd);
    assert.equal(cmd.workout, 'pushup');
    assert.equal(cmd.reps, 6);
    assert.equal(cmd.sets, 1);
    assert.equal(cmd.action, 'start_workout');
  });

  it('parses Egyptian colloquial spoken numbers and sets', () => {
    const cmd = parseLocalVoiceCommand('اعمل تلاتة ضغط', 'ar');
    assert.ok(cmd);
    assert.equal(cmd.workout, 'pushup');
    assert.equal(cmd.reps, 3);

    const cmdSet = parseLocalVoiceCommand('اعمل مجموعة واحدة ضغط 8 عدات', 'ar');
    assert.ok(cmdSet);
    assert.equal(cmdSet.workout, 'pushup');
    assert.equal(cmdSet.sets, 1);
    assert.equal(cmdSet.reps, 8);
  });

  it('parses dumbbell and barbell commands in Arabic and English', () => {
    const db = parseLocalVoiceCommand('جرب العب دمبل', 'ar');
    assert.ok(db);
    assert.equal(db.workout, 'dumbbell_curl');
    assert.equal(db.reps, 3);

    const bar = parseLocalVoiceCommand('العب البار 5 عدات', 'ar');
    assert.ok(bar);
    assert.equal(bar.workout, 'barbell_curl');
    assert.equal(bar.reps, 5);

    const dbTypo = parseLocalVoiceCommand('جرب دابل 4', 'ar');
    assert.ok(dbTypo);
    assert.equal(dbTypo.workout, 'dumbbell_curl');
    assert.equal(dbTypo.reps, 4);

    const en = parseLocalVoiceCommand('do 2 sets of 6 pushups', 'en');
    assert.ok(en);
    assert.equal(en.workout, 'pushup');
    assert.equal(en.sets, 2);
    assert.equal(en.reps, 6);
  });

  it('parses outfit commands including Human Skin & Taekwondo', () => {
    const tkd = parseLocalVoiceCommand('لبسه طقم تايكوندو', 'ar');
    assert.ok(tkd);
    assert.equal(tkd.outfit, 'taekwondo');

    const skin = parseLocalVoiceCommand('اعرض الجلد البشري للكل', 'ar');
    assert.ok(skin);
    assert.equal(skin.outfit, 'base_skin');
    assert.equal(skin.applyOutfitToAll, true);
  });

  it('parses stop, speed, gender, athlete, and returns null for chatter', () => {
    assert.equal(parseLocalVoiceCommand('وقف', 'ar')?.action, 'stop');
    assert.equal(parseLocalVoiceCommand('أسرع', 'ar')?.speed, 1.5);
    assert.equal(parseLocalVoiceCommand('الرجالة', 'ar')?.gender, 'male');
    assert.equal(parseLocalVoiceCommand('لاعب رقم 4', 'ar')?.athleteId, '04');
    assert.equal(parseLocalVoiceCommand('الجو النهاردة جميل', 'ar'), null);
  });

  it('clamps reps and sets within safe anatomical bounds', () => {
    assert.equal(clampReps(0), 1);
    assert.equal(clampReps(99), 20);
    assert.equal(clampSets(0), 1);
    assert.equal(clampSets(12), 5);
  });
});
