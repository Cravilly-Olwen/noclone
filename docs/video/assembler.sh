#!/bin/sh
# Assemble la vidéo finale de 10 minutes, la pub puis la présentation.
# Il faut d'abord rendre pub3.mp4 (python3 pub3.py rendu), puis video_seule.mp4 et son.m4a (python3 video.py rendu).
# Le morceau morocco.mp3 n'est pas dans le dépôt.
set -e
cd "$(dirname "$0")"

# La musique commence une mesure avant le verse 2 (1:22) et dure 84,3 s.
# Le gain de -6,06 dB la ramène à -15 LUFS, juste au-dessus des voix réglées à -16 LUFS.
ffmpeg -y -v error -i morocco.mp3 \
  -af "atrim=start=80.089:duration=84.3,asetpts=PTS-STARTPTS,volume=-6.06dB,afade=t=in:d=0.3,afade=t=out:st=83.3:d=1.0,aresample=48000,apad,atrim=0:84.3" \
  -ac 2 morocco_pub.wav

# Le son de la présentation
ffmpeg -y -v error -i son.m4a -ar 48000 -ac 2 son_video.wav

# La musique de la pub puis les voix, à la suite
ffmpeg -y -v error -i morocco_pub.wav -i son_video.wav \
  -filter_complex "[0:a]aformat=sample_rates=48000:channel_layouts=stereo[a];[1:a]aformat=sample_rates=48000:channel_layouts=stereo[b];[a][b]concat=n=2:v=0:a=1[o]" \
  -map "[o]" -c:a aac -b:a 160k son_final.m4a

# La pub puis la présentation, sans réencoder l'image
printf "file 'pub3.mp4'\nfile 'video_seule.mp4'\n" > liste.txt
ffmpeg -y -v error -f concat -safe 0 -i liste.txt -c copy video_finale_seule.mp4

# L'image et le son réunis
ffmpeg -y -v error -i video_finale_seule.mp4 -i son_final.m4a -map 0:v -map 1:a -c copy -shortest \
  -movflags +faststart noclone_video_10min.mp4
echo "noclone_video_10min.mp4 prête"
