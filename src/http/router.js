function normalizePath(path) {
  if (typeof path !== 'string' || path.length === 0) {
    throw new TypeError('Route paths must be non-empty strings.');
  }

  const pathWithoutQuery = path.split(/[?#]/, 1)[0] || '/';
  if (!pathWithoutQuery.startsWith('/')) {
    throw new TypeError('Route paths must start with /.');
  }

  const withoutTrailingSlash = pathWithoutQuery.replace(/\/+$/, '');
  return withoutTrailingSlash || '/';
}

function splitPath(path) {
  return path === '/' ? [] : path.slice(1).split('/');
}

function compilePath(path) {
  const normalizedPath = normalizePath(path);
  const segments = splitPath(normalizedPath);
  const parameters = [];

  const compiledSegments = segments.map((segment) => {
    if (!segment.startsWith(':')) return { dynamic: false, value: segment };

    const name = segment.slice(1);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      throw new TypeError('Route parameter names must be valid identifiers.');
    }

    parameters.push(name);
    return { dynamic: true, name };
  });

  return { path: normalizedPath, segments: compiledSegments, parameters };
}

function matchPath(route, requestPath) {
  let normalizedRequestPath;
  try {
    normalizedRequestPath = normalizePath(requestPath);
  } catch {
    return null;
  }

  const requestSegments = splitPath(normalizedRequestPath);
  if (requestSegments.length !== route.segments.length) return null;

  const params = {};
  for (let index = 0; index < route.segments.length; index += 1) {
    const routeSegment = route.segments[index];
    const requestSegment = requestSegments[index];

    if (!routeSegment.dynamic) {
      if (routeSegment.value !== requestSegment) return null;
      continue;
    }

    let decodedValue;
    try {
      decodedValue = decodeURIComponent(requestSegment);
    } catch {
      return null;
    }

    Object.defineProperty(params, routeSegment.name, {
      value: decodedValue,
      enumerable: true,
      writable: false,
      configurable: true,
    });
  }

  return params;
}

export function createRouter() {
  const routes = [];

  return {
    register(method, path, handler) {
      if (typeof method !== 'string' || method.trim() === '') {
        throw new TypeError('Route methods must be non-empty strings.');
      }
      if (typeof handler !== 'function') {
        throw new TypeError('Route handlers must be functions.');
      }

      const compiledPath = compilePath(path);
      const normalizedMethod = method.toUpperCase();
      const duplicate = routes.some(
        (route) => route.method === normalizedMethod && route.path.path === compiledPath.path,
      );
      if (duplicate) {
        throw new TypeError(`A route already exists for ${normalizedMethod} ${compiledPath.path}.`);
      }

      routes.push({ method: normalizedMethod, path: compiledPath, handler });
      return this;
    },

    dispatch(method, requestPath, request = undefined) {
      if (typeof method !== 'string') return null;

      const normalizedMethod = method.toUpperCase();
      for (const route of routes) {
        if (route.method !== normalizedMethod) continue;

        const params = matchPath(route.path, requestPath);
        if (params !== null) {
          return route.handler({ request, method: normalizedMethod, path: requestPath, params });
        }
      }

      return null;
    },
  };
}
