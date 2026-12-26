package com.omnibotpet.app;

import java.util.Calendar;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Local offline dialogue with unified cross-game wake words. No Android or network dependencies. */
public final class VoiceCommands {
    public static final int TALK = 0, ALARM = 1, TIMER = 2, STOP = 3;

    public static final class Reply {
        public final int kind, hour, minute, seconds;
        public final String text;
        Reply(String text) { this(TALK, text, -1, -1, 0); }
        Reply(int kind, String text, int h, int m, int seconds) {
            this.kind = kind;
            this.text = text;
            this.hour = h;
            this.minute = m;
            this.seconds = seconds;
        }
    }

    private static final String NUM = "[零〇一二两三四五六七八九十\\d]{1,4}";
    private static final Pattern CLOCK = Pattern.compile(
        "(凌晨|早晨|早上|上午|下午|中午|晚上|夜里|傍晚)?(" + NUM + ")(?:点钟?|[:：])(半|一刻|三刻|" + NUM + ")?分?"
    );
    private static final Pattern DURATION = Pattern.compile("(" + NUM + ")(个小时|小时|分钟|秒钟|秒)");
    private static final Pattern PREFIX = Pattern.compile("^(hi|hey|嗨|嘿|海|还|害|嗨呀|喂|哈喽|你好|您好|哈啰)");

    private static final String[] NAMES = {
        "小灵", "守岸人", "爱弥斯", "清宵", "莉莉", "达妮娅", "漂泊者",
        "卡提希娅", "尤诺", "莫宁", "西格莉卡", "胡桃", "祀",
        "银狼", "绯英", "黍", "史尔特尔", "莫菲丝", "灰姑娘", "曳尔沐", "安魂曲", "丰川祥子", "若叶睦",
        "艾娅", "露希儿", "安娜",
        "菲比", "千咲", "心", "绯雪", "琳奈", "穗穗", "今汐", "弗洛洛", "椿",
        "珂莱塔", "长离", "锁暝", "洛可可", "露帕", "嘉贝莉娜", "露西", "芙宁娜"
    };
    private static final String[] ALIASES = {
        "(?:小[灵铃林零琳])",
        "(?:[守手首收][岸按安爱暗][人仁])",
        "(?:[爱艾唉哎埃][弥米迷密咪][斯思丝四])",
        "(?:[清青倾轻请][宵消销笑霄小晓])",
        "(?:[莉丽李力利黎里][莉丽李力利黎里])",
        "(?:[达大打][尼妮你][娅亚雅呀])",
        "(?:漂泊[者着])",
        "(?:卡提[希西][娅亚雅呀])",
        "(?:[尤优由][诺娜])",
        "(?:[莫默][宁凝])",
        "(?:西格[莉丽]卡)",
        "(?:[胡狐湖][桃涛陶])",
        "(?:[祀四似思])",
        "(?:[银音][狼朗郎])",
        "(?:[绯飞非][英樱影])",
        "(?:[黍数树书暑])",
        "(?:史尔特尔)",
        "(?:[莫默][菲飞][丝思斯])",
        "(?:灰姑娘)",
        "(?:[曳也夜]尔[沐木目])",
        "(?:安魂曲)",
        "(?:(?:丰川)?[祥翔想][子紫])",
        "(?:(?:若叶)?[睦木幕])",
        "(?:[艾爱][娅亚雅])",
        "(?:[露路陆][希西溪]儿)",
        "(?:安[娜纳])",
        "(?:[菲非飞][比碧])",
        "(?:千[咲笑])",
        "(?:[心欣芯])",
        "(?:[绯非飞]雪)",
        "(?:[琳林][奈耐娜])",
        "(?:[穗岁][穗岁])",
        "(?:[今金][汐夕西])",
        "(?:[弗佛][洛罗][洛罗])",
        "(?:[椿春])",
        "(?:[珂科可][莱来]塔)",
        "(?:[长常][离黎丽])",
        "(?:[锁索][暝明鸣])",
        "(?:[洛罗][可克][可克])",
        "(?:[露路][帕怕])",
        "(?:[嘉加家][贝倍][莉丽]娜)",
        "(?:[露路][西希])",
        "(?:[芙符福][宁凝][娜纳])"
    };

    public static String forCharacter(String id) {
        if ("shorekeeper".equals(id)) return "守岸人";
        if ("aemeath".equals(id)) return "爱弥斯";
        if ("qingxiao".equals(id)) return "清宵";
        if ("lily".equals(id)) return "莉莉";
        if ("denia".equals(id)) return "达妮娅";
        if (id != null && id.startsWith("rover-")) return "漂泊者";
        if ("cartethyia".equals(id)) return "卡提希娅";
        if ("iuno".equals(id)) return "尤诺";
        if ("mornye".equals(id)) return "莫宁";
        if ("sigrika".equals(id)) return "西格莉卡";
        if ("hutao".equals(id)) return "胡桃";
        if ("si".equals(id)) return "祀";
        if ("silver-wolf".equals(id)) return "银狼";
        if ("feiying".equals(id)) return "绯英";
        if ("shu".equals(id)) return "黍";
        if ("surtr".equals(id)) return "史尔特尔";
        if ("morpheus".equals(id)) return "莫菲丝";
        if ("cinderella".equals(id)) return "灰姑娘";
        if ("elyms".equals(id)) return "曳尔沐";
        if ("lacrimosa".equals(id)) return "安魂曲";
        if ("sakiko".equals(id)) return "丰川祥子";
        if ("mutsumi".equals(id)) return "若叶睦";
        if ("aya".equals(id)) return "艾娅";
        if ("lucielle".equals(id)) return "露希儿";
        if ("anna".equals(id)) return "安娜";
        if ("phoebe".equals(id)) return "菲比";
        if ("chisa".equals(id)) return "千咲";
        if ("hsin".equals(id)) return "心";
        if ("hiyuki".equals(id)) return "绯雪";
        if ("lynae".equals(id)) return "琳奈";
        if ("suisui".equals(id)) return "穗穗";
        if ("jinhsi".equals(id)) return "今汐";
        if ("phrolova".equals(id)) return "弗洛洛";
        if ("camellya".equals(id)) return "椿";
        if ("carlotta".equals(id)) return "珂莱塔";
        if ("changli".equals(id)) return "长离";
        if ("suoming".equals(id)) return "锁暝";
        if ("roccia".equals(id)) return "洛可可";
        if ("lupa".equals(id)) return "露帕";
        if ("galbrena".equals(id)) return "嘉贝莉娜";
        if ("lucy".equals(id)) return "露西";
        if ("furina".equals(id)) return "芙宁娜";
        return "小灵";
    }

    public static boolean validName(String name) {
        for (String n : NAMES) if (n.equals(name)) return true;
        return false;
    }

    private Pattern alias;
    private long until, greetingUntil;
    private boolean askingTime;
    private Reply pending;

    public VoiceCommands(String name) { setName(name); }

    public void setName(String name) {
        int i = 0;
        for (int k = 0; k < NAMES.length; k++) {
            if (NAMES[k].equals(name)) { i = k; break; }
        }
        alias = Pattern.compile("^" + ALIASES[i]);
        reset();
    }

    private void reset() { until = 0; greetingUntil = 0; askingTime = false; pending = null; }
    public boolean awake(long now) { return now < until; }

    private static String clean(String s) {
        return s.toLowerCase(Locale.ROOT).replaceAll("[\\s，。！？,.!?、]+", "");
    }

    private String afterWake(String s, long now, boolean partial) {
        Matcher prefix = PREFIX.matcher(s);
        boolean greeted = prefix.find();
        String body = greeted ? s.substring(prefix.end()) : s;
        if (greeted && body.isEmpty() && !partial) greetingUntil = now + 2400;
        if (!greeted && now >= greetingUntil) return null;
        Matcher m = alias.matcher(body);
        return m.find() ? body.substring(m.end()) : null;
    }

    public boolean partialWake(String s, long now) { return afterWake(clean(s), now, true) != null; }

    public Reply accept(String sentence, long now, Calendar wall) {
        String s = clean(sentence);
        if (s.isEmpty()) return null;
        if (!awake(now)) { pending = null; askingTime = false; }
        String body = afterWake(s, now, false);
        if (body != null) {
            reset();
            s = body;
        } else if (!awake(now)) return null;
        until = now + 13000;
        if (s.isEmpty()) return new Reply("我在，请说。");
        if (s.matches(".*(取消|不用了|算了|再见|没事了|别设|不要设置|不要定|不需要).*")) {
            reset();
            return new Reply("好的，已取消。");
        }
        if (s.matches(".*(关闭语音|关闭唤醒|停止监听|停止聆听).*")) {
            reset();
            return new Reply(STOP, "已关闭语音唤醒", -1, -1, 0);
        }
        if (pending != null && s.matches("确认|确认设置|确定|确定设置|好的|好|是的|对|可以|没错")) {
            Reply action = pending;
            reset();
            return action;
        }
        if (s.matches(".*(几点了|几点钟了|现在几点|现在是几点|现在时间|现在的时间|报时|时间是几点).*") || s.equals("几点")) {
            pending = null;
            askingTime = false;
            return new Reply("现在是" + wall.get(Calendar.HOUR_OF_DAY) + "点" +
                (wall.get(Calendar.MINUTE) == 0 ? "整" : wall.get(Calendar.MINUTE) + "分") + "。");
        }
        if (s.matches(".*(几号|星期几|周几|几月|日期).*")) {
            pending = null;
            askingTime = false;
            return new Reply("今天是" + (wall.get(Calendar.MONTH) + 1) + "月" + wall.get(Calendar.DAY_OF_MONTH) + "日，星期" +
                "日一二三四五六".charAt(wall.get(Calendar.DAY_OF_WEEK) - 1) + "。");
        }
        Matcher duration = DURATION.matcher(s);
        if (duration.find() && (askingTime || s.matches(".*(倒计时|计时|后|提醒|闹钟).*")) &&
            !s.contains("点") && !s.contains(":")) {
            int n = number(duration.group(1));
            String unit = duration.group(2);
            int seconds = n * (unit.contains("小时") ? 3600 : unit.equals("分钟") ? 60 : 1);
            if (seconds < 1 || seconds > 86400 || duration.find()) {
                pending = null;
                return new Reply("请只说一种单位，比如，十分钟后提醒我。");
            }
            String label = n + unit + "倒计时";
            pending = new Reply(TIMER, label, -1, -1, seconds);
            askingTime = false;
            return new Reply(label + "，确认吗？");
        }
        Matcher clock = CLOCK.matcher(s);
        boolean hasTime = clock.find();
        if (askingTime || pending != null && hasTime || s.matches(".*(闹钟|闹铃|叫我|叫醒|提醒我|脑中|闹中).*")) {
            pending = null;
            askingTime = true;
            if (!hasTime) return new Reply("要设几点的闹钟？");
            String part = clock.group(1), min = clock.group(3);
            int hour = number(clock.group(2));
            int minute = min == null ? 0 : "半".equals(min) ? 30 : "一刻".equals(min) ? 15 : "三刻".equals(min) ? 45 : number(min);
            if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || (part != null && hour > 12) ||
                clock.find() || s.matches(".*(每天|每周|后天|星期|周末|工作日).*")) {
                return new Reply("请说一个具体时间，比如，早上七点半。重复和日期请在时钟里选择。");
            }
            if (part != null) {
                if ("下午晚上傍晚夜里".contains(part) && hour < 12) hour += 12;
                if ("中午".equals(part) && hour < 11) hour += 12;
                if ("凌晨".equals(part) && hour == 12) hour = 0;
            }
            String label = String.format(Locale.ROOT, "%02d:%02d", hour, minute);
            pending = new Reply(ALARM, label, hour, minute, 0);
            askingTime = false;
            String dateHint = s.matches(".*(明天|今天|明早|今晚).*") ? "日期需要在系统时钟核对。" : "";
            return new Reply(dateHint + hour + "点" + (minute == 0 ? "整" : minute + "分") + "的闹钟，确认吗？");
        }
        if (pending != null) return new Reply("请说确认，或者取消。");
        return new Reply("我能报时、查日期、设闹钟和倒计时。");
    }

    private static int number(String str) {
        if (str == null || str.isEmpty()) return -1;
        String s = str.replace('两', '二').replace('〇', '零');
        int idx = s.indexOf('十');
        if (idx >= 0) {
            if (s.length() > 3 || idx > 1 || s.length() - idx > 2 || s.lastIndexOf('十') != idx) return -1;
            int a = idx == 0 ? 1 : number(s.substring(0, idx));
            int b = idx == s.length() - 1 ? 0 : number(s.substring(idx + 1));
            return a < 0 || b < 0 ? -1 : 10 * a + b;
        }
        int result = 0;
        for (char c : s.toCharArray()) {
            int digit = c >= '0' && c <= '9' ? c - '0' : "零一二三四五六七八九".indexOf(c);
            if (digit < 0) return -1;
            result = result * 10 + digit;
        }
        return result;
    }
}
