// Läuft im Ton-Teil des Browsers (AudioWorklet), geladen von src/modules/klang/chain.js. Arbeitet wie analoge
// Oktav-Pedale: Bei jeder Schwingung wird umgeschaltet. So entsteht ein Rechteck mit halber, dann mit viertel Frequenz.
// Erkennt nur einen Ton zugleich. Eingang: Ton ohne Obertöne. Ausgang: Kanal 0 eine Oktave tiefer, Kanal 1 zwei.
const FALL_SECONDS = 0.05; // so schnell folgt die Lautstärke dem ausklingenden Ton
const RISE_SECONDS = 0.003;
const ARM_SHARE = 0.3; // so weit muss der Ton unter null gehen, damit Obertöne nicht als Schwingung zählen
const SILENCE = 0.002;

registerProcessor("octaver", class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.level = 0;
    this.armed = false;
    this.half = 1;
    this.quarter = 1;
    this.stopped = false;
    this.port.onmessage = () => { this.stopped = true; };
  }

  process([input], [output]) {
    const samples = input[0], fall = Math.exp(-1 / (FALL_SECONDS * sampleRate)), rise = 1 - Math.exp(-1 / (RISE_SECONDS * sampleRate));
    for (let i = 0; i < output[0].length; i++) {
      const x = samples ? samples[i] : 0, loud = Math.abs(x);
      this.level = loud > this.level ? this.level + (loud - this.level) * rise : this.level * fall;
      if (x < -Math.max(SILENCE, this.level * ARM_SHARE)) this.armed = true;
      if (this.armed && x >= 0) {
        this.armed = false;
        this.half = -this.half;
        if (this.half > 0) this.quarter = -this.quarter;
      }
      const level = this.level > SILENCE ? this.level : 0;
      output[0][i] = level * this.half;
      output[1][i] = level * this.quarter;
    }
    return !this.stopped;
  }
});
