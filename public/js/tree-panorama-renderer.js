const fullTurn = Math.PI * 2;

export function cameraBasis(yaw, pitch) {
    const sinYaw = Math.sin(yaw);
    const cosYaw = Math.cos(yaw);
    const sinPitch = Math.sin(pitch);
    const cosPitch = Math.cos(pitch);

    return {
        forward: [sinYaw * cosPitch, sinPitch, cosYaw * cosPitch],
        right: [cosYaw, 0, -sinYaw],
        up: [-sinYaw * sinPitch, cosPitch, -cosYaw * sinPitch],
    };
}

const vertexSource = `
    attribute vec2 position;
    varying vec2 viewPoint;

    void main() {
        viewPoint = position;
        gl_Position = vec4(position, 0.0, 1.0);
    }
`;

function fragmentSource(precision) {
    return `
        precision ${precision} float;
        varying vec2 viewPoint;
        uniform sampler2D photograph;
        uniform vec3 forward;
        uniform vec3 right;
        uniform vec3 up;
        uniform vec2 span;

        void main() {
            vec3 direction = normalize(forward + right * span.x * viewPoint.x + up * span.y * viewPoint.y);
            float longitude = 0.5 + atan(direction.x, direction.z) / 6.28318530718;
            float latitude = 0.5 - asin(clamp(direction.y, -1.0, 1.0)) / 3.14159265359;
            gl_FragColor = texture2D(photograph, vec2(longitude, latitude));
        }
    `;
}

function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error(message);
    }
    return shader;
}

function createWebGLBackend(gl) {
    const precision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision ? 'highp' : 'mediump';
    const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource(precision));
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const message = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        throw new Error(message);
    }

    gl.useProgram(program);
    const position = gl.getAttribLocation(program, 'position');
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const uniforms = Object.fromEntries(['forward', 'right', 'up', 'span', 'photograph'].map((name) => [
        name, gl.getUniformLocation(program, name),
    ]));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(uniforms.photograph, 0);

    return {
        upload(image) {
            const source = limitImageWidth(image, gl.getParameter(gl.MAX_TEXTURE_SIZE));
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
            if (gl.getError() !== gl.NO_ERROR) throw new Error('Panorama texture unavailable');
        },
        render({ forward, right, up }, horizontal, vertical, width, height) {
            if (gl.isContextLost()) return;
            gl.viewport(0, 0, width, height);
            gl.uniform3fv(uniforms.forward, forward);
            gl.uniform3fv(uniforms.right, right);
            gl.uniform3fv(uniforms.up, up);
            gl.uniform2f(uniforms.span, horizontal, vertical);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        },
    };
}

function limitImageWidth(image, limit) {
    if (image.width <= limit) return image;
    const scaled = document.createElement('canvas');
    scaled.width = 2 ** Math.floor(Math.log2(limit));
    scaled.height = scaled.width / 2;
    scaled.getContext('2d').drawImage(image, 0, 0, scaled.width, scaled.height);
    return scaled;
}

function createCanvasBackend(context) {
    let texture;
    let frame;

    function upload(image) {
        const source = document.createElement('canvas');
        source.width = Math.min(2048, image.width);
        source.height = Math.round(image.height * source.width / image.width);
        const input = source.getContext('2d', { willReadFrequently: true });
        input.drawImage(image, 0, 0, source.width, source.height);
        texture = input.getImageData(0, 0, source.width, source.height);
    }

    function render({ forward, right, up }, horizontal, vertical, width, height) {
        if (frame?.width !== width || frame.height !== height) frame = context.createImageData(width, height);
        const pixels = frame.data;
        const { data: source, width: sourceWidth, height: sourceHeight } = texture;
        let target = 0;

        for (let y = 0; y < height; y++) {
            const top = vertical * (1 - 2 * (y + 0.5) / height);
            const xBase = forward[0] + up[0] * top;
            const yWorld = forward[1] + up[1] * top;
            const zBase = forward[2] + up[2] * top;

            for (let x = 0; x < width; x++) {
                const side = horizontal * (2 * (x + 0.5) / width - 1);
                const length = Math.sqrt(1 + top * top + side * side);
                const longitude = 0.5 + Math.atan2(xBase + right[0] * side, zBase + right[2] * side) / fullTurn;
                const latitude = 0.5 - Math.asin(Math.max(-1, Math.min(1, yWorld / length))) / Math.PI;
                const row = Math.min(sourceHeight - 1, Math.floor(latitude * sourceHeight)) * sourceWidth;
                const column = Math.floor(longitude * sourceWidth) % sourceWidth;
                const sourceIndex = (row + column) * 4;
                pixels[target] = source[sourceIndex];
                pixels[target + 1] = source[sourceIndex + 1];
                pixels[target + 2] = source[sourceIndex + 2];
                pixels[target + 3] = 255;
                target += 4;
            }
        }

        context.putImageData(frame, 0, 0);
    }

    return { upload, render };
}

export function createPanoramaRenderer(canvas, sources) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false });
    const context = gl ? null : canvas.getContext('2d', { alpha: true });
    const viewportLimit = gl ? gl.getParameter(gl.MAX_VIEWPORT_DIMS) : [Infinity, Infinity];
    const textureLimit = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 2048;
    const compactDisplay = window.matchMedia('(max-width: 760px)').matches;
    const qualityLimit = compactDisplay || navigator.deviceMemory <= 4 ? 4096 : 8192;
    const downloadLimit = navigator.connection?.saveData ? 2048 : qualityLimit;
    const compatibleSources = sources.filter(({ width }) => width <= Math.min(textureLimit, downloadLimit));
    const imageSources = compatibleSources.length ? compatibleSources : sources.slice(-1);
    const image = new Image();
    let sourceIndex = 0;
    let backend;
    let ready = false;
    let aspect = 1;
    let camera = { yaw: 0, pitch: 0, fov: Math.PI / 3 };

    function draw(nextCamera) {
        camera = nextCamera;
        if (!ready) return;
        const vertical = Math.tan(camera.fov / 2);
        backend.render(cameraBasis(camera.yaw, camera.pitch), vertical * aspect, vertical, canvas.width, canvas.height);
    }

    function resize(width, height) {
        if (width <= 0 || height <= 0) return;
        aspect = width / height;
        const pixelLimit = gl ? 3200000 : 150000;
        const deviceScale = gl ? Math.min(window.devicePixelRatio || 1, 1.65) : 1;
        const scale = Math.min(
            deviceScale,
            Math.sqrt(pixelLimit / (width * height)),
            viewportLimit[0] / width,
            viewportLimit[1] / height,
        );
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        draw(camera);
    }

    function showImage() {
        if (!backend || gl?.isContextLost()) return;
        try {
            backend.upload(image);
            ready = true;
            draw(camera);
            canvas.dataset.panoramaState = 'ready';
        } catch {
            ready = false;
            loadNextImage();
        }
    }

    function loadNextImage() {
        const source = imageSources[sourceIndex++];
        canvas.dataset.panoramaState = source ? 'loading' : 'unavailable';
        if (source) image.src = source.url;
    }

    function prepareBackend() {
        try {
            backend = gl ? createWebGLBackend(gl) : context && createCanvasBackend(context);
            canvas.dataset.renderer = backend ? (gl ? 'webgl' : 'canvas2d') : 'none';
        } catch {
            backend = null;
            canvas.dataset.renderer = 'none';
        }
        canvas.dataset.panoramaState = backend ? 'loading' : 'unavailable';
    }

    prepareBackend();
    canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        ready = false;
        canvas.dataset.panoramaState = 'unavailable';
    });
    canvas.addEventListener('webglcontextrestored', () => {
        prepareBackend();
        if (image.complete && image.naturalWidth) showImage();
        else if (image.complete && backend) loadNextImage();
    });
    image.addEventListener('load', showImage);
    image.addEventListener('error', loadNextImage);
    if (backend) loadNextImage();

    return { draw, resize };
}
