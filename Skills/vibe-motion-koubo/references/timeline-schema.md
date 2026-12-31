# 时间线记录 schema（v1，自写；方法借鉴 ai-year-in-review 公开工程，未复制其代码/素材）

许可前提：源工程根无 LICENSE（默认保留所有权利）→ 只采纳表结构/约定/方法，代码与素材自写。
帧率统一 30fps（meta.json.fps）；帧号从 0 起，入含出不含；秒为十进制。

## 文件（项目 07-剪辑工程/timeline/）
- meta.json: {fps, total_frames, total_sec, warp?: [[story_frame, final_frame],...], notes}
- rough.csv: seg_id,type(口播|留黑),purpose,in_sec,out_sec,in_frame,out_frame,frames,src_in_frame,src_out_frame,map_in_frame,map_out_frame
  粗剪口播取舍+留黑；src=原始素材帧；map=换算到成片的区间（无变速时=in/out）。
- handles.csv: seg_id,side(入点前|出点后),black_seg,in_frame,out_frame,frames,src_in_frame,src_out_frame,ref_frame
  转场余量（J/L 切、动作延续取用），与留黑重叠不增时长。
- shots.csv: seg_id,in_sec,out_sec,dur_sec,in_frame,out_frame,main_picture(出镜|动效|全屏动效|punch-in),安排
  成片主画面段（多层叠加只记主画面）。
- sfx.csv: id,shot_seg,hit_sec,hit_frame,action(新增|调整|沿用),tone,category,in_sec,out_sec,peak_dbfs,target_rms_dbfs,pan_start,pan_end,rate,shift_ms,gain_db
  音效落点+电平+声像(-1..1)+速度+时移+增益；重音对动作命中帧。
- subs.json: [[start_sec,end_sec,text],...] 字幕/屏幕文字统一数据源。

## 约定
- 换口播须按新录音重定 rough 剪点，再调 shots/sfx（不可直接沿用旧帧）。
- 占位图/虚构数字≠真实记录；演绎/真实分开标注。
- 查询用 scripts/lookup.py（秒↔帧+重叠段）；warp 变速后同步 meta.warp。
