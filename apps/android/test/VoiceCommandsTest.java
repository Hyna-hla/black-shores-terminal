package com.omnibotpet.app;

import java.util.Calendar;
import java.util.GregorianCalendar;

public final class VoiceCommandsTest {
    static final Calendar wall = new GregorianCalendar(2026, 5, 10, 13, 7);
    static int count;
    static long now = 100000;
    static VoiceCommands bot = new VoiceCommands("小灵");

    static VoiceCommands.Reply say(String s) { return bot.accept(s, now += 2000, wall); }
    static void ok(boolean test) {
        if (!test) throw new AssertionError("check " + (count + 1));
        count++;
    }

    public static void main(String[] args) {
        // Exercise the names actually shown in the mobile picker.
        for (int i = 0; i < args.length; i += 2) {
            String name = args[i + 1];
            ok(VoiceCommands.forCharacter(args[i]).equals(name));
            ok(VoiceCommands.validName(name));
            ok(new VoiceCommands(name).accept("嗨，" + name + "，现在几点了", now, wall) != null);
        }
        // Unified wake words including 小灵 and cross-game characters
        ok(say("现在几点了") == null);
        ok(say("嗨，小灵，现在几点了？").text.contains("13点7分"));
        ok(say("嗨，小灵，早上七点叫我。").text.contains("7点整"));
        ok(say("确认").hour == 7);
        ok(say("嗨，小灵，倒计时五分钟。").text.contains("确认"));
        ok(say("确认").seconds == 300);

        String[] names = {"守岸人", "爱弥斯", "清宵", "莉莉", "达妮娅", "胡桃", "银狼", "黍", "祀", "丰川祥子", "若叶睦"};
        String[] transcripts = {
            "你好 手 爱人 今天 星期几",
            "嘿 唉 迷思 现在 几点 了",
            "害 倾销",
            "害 丽丽",
            "害 达尼亚",
            "嗨 胡桃 现在 几点 了",
            "嗨 银狼 今天 星期几",
            "你好 黍",
            "嗨 祀",
            "嗨 祥子",
            "嗨 睦",
        };
        for (int i = 0; i < names.length; i++) {
            bot.setName(names[i]);
            ok(say(transcripts[i]) != null);
        }
        ok(VoiceCommands.forCharacter("silver-wolf").equals("银狼"));
        ok(VoiceCommands.forCharacter("hutao").equals("胡桃"));
        for (String[] pair : new String[][] {{"aya", "艾娅"}, {"lucielle", "露希儿"}, {"anna", "安娜"}}) {
            ok(VoiceCommands.forCharacter(pair[0]).equals(pair[1]));
            ok(VoiceCommands.validName(pair[1]));
            VoiceCommands listener = new VoiceCommands(pair[1]);
            ok(listener.accept("嗨，" + pair[1] + "，现在几点了", now, wall).text.contains("13点7分"));
        }
        ok(VoiceCommands.forCharacter("unknown-id").equals("小灵"));
        ok(say("停止监听").kind == VoiceCommands.STOP);

        // LocalOnlyWebViewClient URL guard (PetUrlGuard)
        ok(PetUrlGuard.isAllowedPetUrl("file:///android_asset/index.html"));
        ok(PetUrlGuard.isAllowedPetUrl("file:///android_asset/vendor/avatars/shorekeeper.json"));
        ok(PetUrlGuard.isAllowedPetUrl("data:image/webp;base64,AAAA"));
        ok(PetUrlGuard.isAllowedPetUrl("blob:file:///1234"));
        ok(!PetUrlGuard.isAllowedPetUrl("https://bbs.mihoyo.com"));
        ok(!PetUrlGuard.isAllowedPetUrl("http://127.0.0.1:8080/"));
        ok(!PetUrlGuard.isAllowedPetUrl("https://example.com/"));
        ok(!PetUrlGuard.isAllowedPetUrl("file:///etc/passwd"));
        ok(!PetUrlGuard.isAllowedPetUrl("file:///android_asset/../secret"));
        ok(!PetUrlGuard.isAllowedPetUrl("javascript:alert(1)"));
        ok(!PetUrlGuard.isAllowedPetUrl(""));

        System.out.println("Voice checks passed: " + count);
    }
}
