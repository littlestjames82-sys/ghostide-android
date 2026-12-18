package com.ghostide.app;
public final class AiTest {
    static int n=0;
    static void ok(boolean c,String m){ n++; if(!c) throw new AssertionError(m); }
    public static void main(String[] a){
        AiLifecycle l=new AiLifecycle();
        ok(l.state()==AiLifecycle.State.ABSENT,"absent");
        l.bound(); ok(l.state()==AiLifecycle.State.BOUND_IDLE,"bound");
        l.loading(); l.loaded(1000);
        ok(!l.idleDue(1000+59999,60000),"not due");
        ok(l.idleDue(1000+60000,60000),"due 60s");
        l.pin(); ok(!l.idleDue(999999,60000),"pinned");
        l.unpin(); l.generating();
        ok(!l.idleDue(999999,60000),"generating not due");
        l.generated(200000); ok(!l.idleDue(200000,60000),"fresh");
        ok(!l.recordDeath(0,false),"idle death no count");
        ok(!l.recordDeath(1000,true),"death1");
        ok(!l.recordDeath(2000,true),"death2");
        ok(l.recordDeath(3000,true),"crash loop trips");
        AiLifecycle l2=new AiLifecycle();
        l2.recordDeath(0,true); l2.recordDeath(400000,true);
        ok(!l2.recordDeath(800000,true),"spread deaths no trip");
        // Phase 2 protocol pins (pure logic)
        ok(AiProtocol.VERSION==1,"proto v1");
        ok(AiProtocol.TX_LOAD!=AiProtocol.TX_GENERATE
            && AiProtocol.TX_STOP!=AiProtocol.TX_FREE
            && AiProtocol.TX_STATUS!=AiProtocol.TX_PING,
            "tx codes distinct");
        ok(AiProtocol.promptError("hi")==null,"prompt ok");
        ok(AiProtocol.promptError(null)!=null,"null prompt");
        StringBuilder big=new StringBuilder();
        for(int i=0;i<AiProtocol.MAX_PROMPT_CHARS+1;i++)
            big.append('x');
        ok(AiProtocol.promptError(big.toString())!=null,
            "oversize prompt rejected");
        ok(AiProtocol.pieceChunks(0)==1,"empty piece 1");
        ok(AiProtocol.pieceChunks(
            AiProtocol.MAX_PIECE_CHARS)==1,"max piece 1");
        ok(AiProtocol.pieceChunks(
            AiProtocol.MAX_PIECE_CHARS+1)==2,"split 2");
        ok(AiProtocol.pieceChunks(
            AiProtocol.MAX_PIECE_CHARS*3)==3,"split 3");
        // Phase 3 idle/trim pins
        ok(AiLifecycle.idleMsForSeconds(60)==60000,"idle 60");
        ok(AiLifecycle.idleMsForSeconds(0)==0,"idle never");
        ok(AiLifecycle.idleMsForSeconds(-5)==0,"idle neg never");
        ok(AiLifecycle.idleMsForSeconds(1)==10000,"idle clamp lo");
        ok(AiLifecycle.idleMsForSeconds(99999)==3600000,"idle clamp hi");
        AiLifecycle l3=new AiLifecycle();
        ok(l3.idleCheckDelayMs(0,60000)==-1,"absent no schedule");
        l3.bound(); l3.loaded(1000);
        ok(l3.idleCheckDelayMs(1000,60000)==60000,"delay full");
        ok(l3.idleCheckDelayMs(31000,60000)==30000,"delay half");
        ok(l3.idleCheckDelayMs(999999,60000)==0,"delay overdue");
        ok(l3.idleCheckDelayMs(1000,0)==-1,"never no schedule");
        l3.pin();
        ok(l3.idleCheckDelayMs(999999,60000)==60000,"pinned recheck");
        ok(!l3.idleDue(999999,60000),"pinned not due");
        l3.unpin(); ok(l3.idleDue(999999,60000),"unpin due");
        l3.generating();
        ok(l3.idleCheckDelayMs(999999,60000)==-1,"gen no schedule");
        ok(AiLifecycle.shouldTrimUnload(15,false),"trim critical");
        ok(AiLifecycle.shouldTrimUnload(40,false),"trim bg");
        ok(!AiLifecycle.shouldTrimUnload(15,true),"trim gen guard");
        ok(!AiLifecycle.shouldTrimUnload(5,false),"trim low no");
        System.out.println("AiTest OK "+n);
    }
}
