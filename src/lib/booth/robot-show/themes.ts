// 관상 · 손금 풀이 문장의 뜻 갈래 — 한 결과 안에서 같은 갈래가 두 번 나오지 않게 고른다(reading.ts pickTelling).
// 2026-12-15 SBS 작가: 「관상에서 약간 서로 비슷한 말이 있더라구요」 — 글자는 달라도 「속마음을 말 못 해요」 · 「믿음을 얻어요」 같은 뜻이 한 장에 두세 번 나왔다.
// S = 「그래서 …」(무엇을 얻나), M = 아쉬운 점(무엇을 잃나). 값 = 그 갈래 문장의 녹음 열쇠(sayKey) 모음.
// 문장을 새로 쓰면 이 표에도 넣는다(시험이 빠진 문장을 잡는다). 처음 나눈 것은 .test-build/sim/tag.mjs(언어 모델, 2026-12-15).
//   S1 믿음 · 신뢰  S2 사람이 모임 · 인연  S3 꾸준함 · 끈기  S4 판단력 · 보는 눈  S5 추진력 · 앞장섬  S6 재물 · 살림  S7 말솜씨  S8 배움 · 머리
//   S9 다정 · 배려 · 중재  S10 감각 · 재미 · 상상  S11 차분함  S12 원칙 · 곧음  S13 존재감  S14 위기에 강함  S15 독립  S16 편안 · 화목  S17 기타
//   M1 속마음을 말 못 함  M2 거절 못 함 · 남 먼저  M3 고집  M4 시작이 늦음 · 머뭇  M5 급함  M6 쉬지 못함  M7 기준이 높음  M8 싫증 · 마무리 약함
//   M9 자존심 · 체면  M10 직설 · 무뚝뚝  M11 생각 · 걱정이 많음  M12 돈 · 셈에 소홀  M13 도움을 청하지 못함  M14 휩쓸림 · 우유부단  M15 낯가림
//   M16 편한 것만 · 도전 피함  M17 큰 것만 보고 작은 일 소홀  M18 기타
const GROUPS: Record<string, string> = {
  M1: 'r-10le8xm r-13kicfb r-16og4q4 r-16ogu8p r-16vqbjc r-16yo952 r-17sxlnv r-18ih7up r-19f2mse r-1clkyrz r-1cxaaqn r-1emuo4s r-1gn5qgt r-1gpfyf2 r-1hhhvla r-1hq4ggk r-1k2oaff r-1mxrj8n r-1oj4vft r-1pjx7mt r-1qy9pi2 r-1t0l59l r-1tchack r-1tzggix r-1uk6kz8 r-1v0jhex r-1vl9a0n r-1wcxsyk r-1whkyjz r-1xkuh36 r-1z4347 r-2cwd8e r-3842t8 r-5ywvcx r-96g70e r-9dpywp r-agw8nf r-ajydcq r-dms9gb r-f2aiwq r-f4e2m3 r-frd1mf r-i81eg4 r-je22uu r-jnow2e r-ktw84q r-kw7gwh r-mnowen r-okvtyf r-prbf0d r-qju9gh r-qvkxf8 r-r0sami r-r78vti r-rkbv9k r-sb1hzv r-sjs5y2 r-txg2eg r-vjc47h r-xr07sm r-z6vf3m',
  M2: 'r-12l6gno r-131mv8f r-14ylf35 r-18mcy9z r-1asnrzc r-1cfdka4 r-1f0bi3a r-1jjrnsh r-1mkuk60 r-1n9i2c5 r-1rqjob8 r-1wpaxec r-1y9naaa r-1ynqpvg r-1ypocee r-hgi4ig r-iivz4y r-ruhax8 r-s9qeao r-w4aqpr r-y9oq3f',
  M3: 'r-1195cqo r-12g4hdj r-14h20wz r-1500t44 r-162xhwa r-1e2rnya r-1egupkp r-1jvfp66 r-1kcuujc r-1kxc6lx r-1oqxu05 r-1ov789w r-1pdyjl8 r-1uh7hp5 r-1xo7wfs r-6b624v r-azksr6 r-dnuvoj r-ij4aal r-m3ncej r-ndl0py r-ne7mz r-v320c9 r-vcb98u',
  M4: 'r-1262por r-13xqvuw r-16kxk7r r-18ftio3 r-19ygqwu r-1bxcolv r-1c8bkca r-1f1asfr r-1f6lgfr r-1mknl5p r-1ni36ww r-1pwh3gh r-1tsohll r-1vlk6ii r-1vtky6f r-4wctvy r-5pxy1c r-5q6g1i r-7hoibd r-7rprhh r-8m1xg0 r-ilta1m r-lbdszw r-nlev3o r-oldc9w r-qcie64 r-tnjo56 r-vpa04x r-wcaggo r-xhwjll r-y3vbmz r-y5vg4a r-yodxqq',
  M5: 'r-195ryi4 r-1d0xwhn r-1g9tvqq r-1ibac1k r-1kpbidz r-1of62fi r-1oxpyvj r-1s1fbeb r-1t7idcs r-3d39lf r-3qdcee r-5gn84s r-690ii8 r-6et6j8 r-928q2v r-9koqf7 r-a22r20 r-as868u r-g8a6tk r-h72d6l r-i5cqu2 r-ikmmy1 r-jlpp89 r-v30qgp r-y4y9lo',
  M6: 'r-175fvpm r-1a3i6ij r-1d51c64 r-1j2uxbj r-1k6pa9i r-1mrqhb7 r-1oenyj r-1p1bveh r-1vaqsjp r-1yvijsk r-56wjpn r-bjtpc r-bprgtm r-ejqo9f r-g8ld2c r-lkixen r-o6lk9l r-thd6v1 r-vqqxm7 r-x53xcf r-zgjo1x',
  M7: 'r-18no2oa r-1qpkr4c r-1vuu33g r-54ng7g r-jux6ef r-qxvc1a r-rh9qkx r-sp9wph r-tgbc9v r-z0d75j',
  M8: 'r-16icd1g r-16tr04p r-1d86sba r-1dp80s2 r-1ebybgk r-1jz5yio r-1lt3af7 r-1q7p60j r-1q8g82f r-1qrl3xi r-1rsbg8j r-1rykij0 r-1x2j618 r-1xl1k5i r-669ohp r-6qw4ih r-9iaa66 r-ag43la r-j8et4f r-kt2xfg r-s9yqcl r-tu3x3j r-tvne58 r-uey5vr r-vr5pbj r-wu8mun',
  M9: 'r-15djrw9 r-19tk0lf r-1a8jzup r-1gpj9qe r-1mk9w21 r-1s3hgiv r-1sco5oj r-1srd37p r-5j5iq5 r-my5zup r-s01jyl r-zik50y',
  M10: 'r-12hrqip r-141c26k r-1bnvwj9 r-1c4hv16 r-1kv6c6u r-1s2jl9m r-1xy9apv r-1z0iguu r-a9qm34 r-fdpupl r-frq3n7 r-fw2528 r-ltswoq r-mrn4aq r-qgutv9 r-rlsgs r-sw3m1b r-u2518n r-v93dgo',
  M11: 'r-1c7rtcv r-1cewjw7 r-1inj0uy r-1k8hzkq r-1kncld1 r-1oc375w r-1r54ess r-1rnuutd r-1s2t30l r-1ttkhhu r-1uqp9ok r-4yqru9 r-5dd73h r-6yy540 r-7a0on8 r-aj17u4 r-c8hk2g r-ddkuhs r-lkyanb r-p8dxzb r-pox79s r-s59fvj r-sk7mbu r-yqtksl r-zd28vd',
  M12: 'r-128n12w r-14uy0pi r-1h7rvcu r-1l9ekoe r-1mx1d9r r-1oubip8 r-7nwrk r-dx0avu r-fw66bu r-lqjef9 r-pc8cfb r-rw21cf r-z44mvl',
  M13: 'r-13rtvx2 r-161l2cv r-16vcxyp r-1d8cgr r-1dm5uze r-1e046b1 r-1fzwgeh r-1klt5ji r-1ma0ny0 r-1p5f66f r-1xzhxhg r-259886 r-2n3j9g r-6aks26 r-apisp1 r-dzn4h5 r-ljdoxl r-q93nor r-qbrmje r-rf1i7u r-tj32eu r-ua0q1y r-vkbhql',
  M14: 'r-1020du1 r-10ho94g r-10r278d r-16fckcm r-17fl9lz r-17gz2c5 r-182eoh1 r-1bs91o4 r-1bv6tcr r-1cikjy0 r-1du79i3 r-1en1aby r-1mspffe r-1vssg0m r-ajjhno r-h6p1y r-hocwyv r-l6x3ci r-rq2hxr r-sfksgo r-t2ixq3 r-u3ejam r-xp8rki r-yhijb6',
  M15: 'r-10ye5ax r-1dsgnok r-1mual8 r-1o4rz6t r-1x3xlwe r-fbeg8x r-itsbbq r-nd93jl r-wnvzdl r-znq7nr',
  M16: 'r-143bolf r-16si147 r-1dil7s1 r-1fluyjh r-1g0aou0 r-1huqqyn r-1iwbnkd r-1ixlqcq r-1nwf8km r-1o3royz r-1occs9v r-1sy0yy8 r-4grtq4 r-5s310v r-7tlcvl r-bjnjut r-cx45t9 r-e03e33 r-h2k8am r-i80wm0 r-it41cz r-stbcwk r-ugerjs r-w7a943 r-x27nd7 r-xdeu2o',
  M17: 'r-1167lw1 r-13qhn1f r-1dsrh6b r-1ehs0eo r-1xwya3w r-e53ufm r-wyrr01',
  M18: 'r-118z8pd r-1gazr7o r-1m19nq4 r-1mhav7 r-1np0425 r-1slpwhj r-1swop2c r-4szajg r-c1rlff r-c90k9t r-g4a6s6 r-jzyjg7 r-mwskms r-n9o55w r-pr3ll1 r-qb87jw r-qzqo20 r-ruhzkz r-ydloy9 r-zn60fr',
  S1: 'r-10lncj9 r-1591m4c r-15egtty r-16spur0 r-18ogkgx r-1dmcw3x r-1et938k r-1i3bwdw r-1jau7s8 r-1m99x6g r-1mbrm0l r-1mr1xki r-1mzre4r r-1n3i718 r-1pxjhqc r-1s71wab r-1sex5ke r-1tadjsa r-1tu0yt4 r-1u4i3d2 r-1v4elby r-1wbeags r-334o7i r-3orm6k r-4s5p0y r-51p3fy r-9s7anv r-9vcni4 r-aiq2iy r-asxma0 r-byohga r-epdnzi r-fo1ifk r-gbx30f r-hbpj7d r-i41mp5 r-iisxoz r-mra5gb r-mt83fq r-qa5kkl r-sqvuqk r-tpx185 r-uhd6jw r-xeuhyy r-xui5q8 r-z896k8 r-zgnk1n r-zibp76',
  S2: 'r-112xhuq r-11lwb3s r-12pw0dn r-151tzfv r-159ko53 r-191d0mk r-1aaffdd r-1arek05 r-1bsbwwh r-1d3190 r-1dxjjbb r-1fprxto r-1gddv06 r-1guh207 r-1i1qitp r-1j4t27d r-1kivxr5 r-1mkueb0 r-1nh94ia r-1nxr7li r-1pnbxam r-1rwmfnh r-1ssmb6c r-1tsjw9n r-1tz2kl0 r-1vonwrr r-1x9hvxq r-1xhpp33 r-20pqnl r-2gxmji r-32n2hm r-3ti202 r-4t3vph r-5rmu8w r-66inro r-6j6b37 r-6khjwu r-6so3io r-6y9tzl r-882vk9 r-b7xzbd r-bjx3hr r-d4dlxd r-gm8a4u r-imy74i r-j1pzqi r-mdise2 r-n27lj6 r-npk51d r-sx5162 r-t4lf10 r-xc3iag r-yytu0d',
  S3: 'r-10fgp1d r-155oh9b r-16eqsjc r-18gj4cv r-1a4djt8 r-1cuzfwk r-1epzrzx r-1eq2sx0 r-1et0s5o r-1gpps0l r-1gqypan r-1j8cy8b r-1k8kw51 r-1kram6c r-1pxnfi9 r-1s95g2q r-1t87co7 r-1ychsd7 r-2bvn7i r-8gm9d2 r-9ru37o r-c39673 r-eqobpp r-i6m81t r-m7ac70 r-pp0wuu r-zbzda0',
  S4: 'r-10djecw r-10sj6sp r-138193l r-14qkixu r-17ziom7 r-1ccgyrd r-1h2yeb5 r-1mbn6t8 r-1mpev0y r-1o1wkxc r-9ey2o2 r-bwbx06 r-cgh86q r-e284mn r-kisdtc r-kzrvv7 r-o8fyms r-ofbo3x r-qp7ni2 r-sxutl3 r-t875xm r-uau9s1',
  S5: 'r-11kfhvg r-12eepqh r-17x5b5l r-181tmz6 r-1ayn7ms r-1bvevdt r-1cplzu2 r-1e5ojmw r-1hvf4ch r-1kv9f9m r-1qxjm8s r-1t8ldya r-1vs4awq r-1wpqlm2 r-1y7nwhs r-4pmzq7 r-5j9w4 r-6b8bel r-6lianz r-7dlvkv r-7vfpde r-84p0cx r-flc7w4 r-fvucs8 r-v6sn8b r-z28emj r-zz2y3e',
  S6: 'r-13ztvbw r-15fdeju r-16vzmqj r-18nkkat r-1a1ugh4 r-1b41mvi r-1bzlftu r-1ch1tha r-1h3w6g2 r-1j6ykac r-1ma5ar0 r-1oky81b r-1p4o4xi r-1pael9j r-1twqkqm r-1u1geu4 r-1va30qq r-1w6aw88 r-1w9br7t r-1y4pzzx r-3nx08o r-46r4aq r-9bs48 r-ay15nc r-bi9in1 r-d5wltx r-hwp0f6 r-ietmc8 r-v66ie r-x47kyj r-ydcqks r-yrls99',
  S7: 'r-13i9e8s r-13wkn6i r-14ni2he r-1795p2f r-1cwl0om r-1i7e4yr r-1jhhn0i r-1jio4r9 r-1n1ikip r-1nm3huc r-1nucova r-1oy53r6 r-1sn5n4b r-1wfxatm r-2u0ux9 r-7kv5fd r-ad52up r-f58v5t r-jezu3k r-kt8w03 r-nq1gt6 r-orc7zz r-zd3whi',
  S8: 'r-1bvyzec r-1lb0x8l r-1m0tqvv r-1mes7w2 r-1owvvzj r-1urjv9n r-1w7scd7 r-1yg4unx r-327dea r-6z1tqg r-8383gy r-fzeyo8 r-hoe1c5 r-l2kzpi r-l3mv5i r-s8iafr r-tt9hgn r-z4uedi',
  S9: 'r-10pqqsm r-11o3j5r r-1491ypj r-14sxfyy r-150ecnr r-15gk90t r-16fsr1r r-17gb8jl r-1damupm r-1evvvqa r-1fgjjl5 r-1h4vjzy r-1h993ub r-1j0nk2n r-1nj0uw0 r-1nsyhg3 r-1qk57xe r-1qrje4b r-1tgo1si r-1tsk0ue r-1w3yu20 r-3omxr2 r-5nkzh r-6ctz6s r-cgf9ud r-famlu4 r-hsye5g r-il9dzd r-jtpazi r-pel76 r-tlf22r',
  S10: 'r-10vyo7w r-11fi3lm r-15smyhd r-18zzxnw r-19hwi86 r-1csu3cj r-1gokf1u r-1jp9epv r-1q6anjv r-1sjqet6 r-1wzi0c4 r-59rmun r-bztmf r-fcvgfy r-fj70or r-jtsozz r-lpw11r r-mc8k0r r-o7kj3q r-qg2zvn r-rub7xs r-s39bbg r-si78o1 r-snjni4 r-tuy245',
  S11: 'r-12e3d0m r-13wvj7y r-1an8wg5 r-1cng2cu r-1dqko9w r-1dt1nsa r-1f55tz7 r-1jrqzgh r-1pj0j3c r-1pnmg4k r-2raxfa r-3shbuh r-6xcl2z r-hgtszy r-kdt0z0 r-lkcoa7 r-quwntr r-xjeoct',
  S12: 'r-1dcysjr r-1r7mg3u r-1rtap3f r-1sc5h0x r-5tz03f r-6154r3 r-85zjxz r-hsqx98',
  S13: 'r-10ogfqb r-1mmpt5h r-1s7x7yh r-9e3z95 r-9xx456 r-aosihb r-nsa7cj r-ovvcpj r-yx7xji r-z17dgo',
  S14: 'r-11b8okt r-11kl7kh r-16i6t8m r-16pytgr r-1d85od2 r-1dlvmpv r-1eyj872 r-1i09tph r-1li8h4x r-1lot8x3 r-1lpqtak r-1ph4oss r-1q0p8r1 r-1sc4zsj r-2pxurk r-2ygo8g r-9mhc7f r-jh4hh0 r-kubd1o r-spb0op r-wuy89z',
  S15: 'r-144c501 r-197u9uu r-19cxcgo r-1a2w8nj r-1pf7b36 r-2am8ra r-3rmap9 r-5th3d9 r-csr0bf r-dzsfmt r-hoyoh6 r-klgnu3 r-myzhau r-sdptak r-tcapu3 r-v6ane5 r-w9wvw5 r-wbgrca',
  S16: 'r-11je942 r-13sie5i r-16qm4g7 r-1c2qpz8 r-1c6suju r-1felyar r-1uafn9x r-1yzda4s r-2tpcp2 r-4435dr r-brn1op r-ga6ggk r-gj1od0 r-k3qulz r-mqlmp0 r-oebol7 r-xcsg1b',
  S17: 'r-16cjdhs r-1nd1ces',
}
/** 녹음 열쇠 → 갈래(S… · M…). 기타(S17 · M18)는 갈래가 없는 것으로 본다 */
export const THEME_OF: Record<string, string> = Object.fromEntries(Object.entries(GROUPS).filter(([t]) => t !== 'S17' && t !== 'M18').flatMap(([t, keys]) => keys.split(' ').map((k) => [k, t])))
/** 갈래를 나눈 모든 문장(기타 포함) — 시험용 */
export const THEMED = new Set(Object.values(GROUPS).flatMap((keys) => keys.split(' ')))
