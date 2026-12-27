// 冒烟测试：数据层逻辑（node 环境，stub 浏览器 API）
global.localStorage = { _d:{}, getItem(k){return this._d[k]||null}, setItem(k,v){this._d[k]=v}, removeItem(k){delete this._d[k]} };
global.document = { createElement(){return {click(){}}}, getElementById(){return null}, body:{appendChild(){}} };

const fs = require("fs");
const path = require("path");
const dir = __dirname;
const src = fs.readFileSync(path.join(dir,"data.js"),"utf8") + "\n" +
            fs.readFileSync(path.join(dir,"health-data.js"),"utf8") + "\n" +
            fs.readFileSync(path.join(dir,"store.js"),"utf8") + "\n" +
            fs.readFileSync(path.join(dir,"test-body.js"),"utf8");
eval(src);
