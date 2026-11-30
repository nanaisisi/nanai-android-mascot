#ifndef NANAI_ANDROID_COMPAT_H
#define NANAI_ANDROID_COMPAT_H

#ifdef ANDROID
#include <errno.h>
#include <sys/types.h>

#ifdef __cplusplus
extern "C" {
#endif

static inline int nanai_android_statx(
    int dirfd,
    const char* pathname,
    int flags,
    unsigned int mask,
    void* statxbuf
) {
    (void)dirfd;
    (void)pathname;
    (void)flags;
    (void)mask;
    (void)statxbuf;
    errno = ENOSYS;
    return -1;
}

static inline int nanai_android_shm_open(const char* name, int oflag, mode_t mode) {
    (void)name;
    (void)oflag;
    (void)mode;
    errno = ENOSYS;
    return -1;
}

#ifdef __cplusplus
}
#endif

#define statx(dirfd, pathname, flags, mask, statxbuf) \
    nanai_android_statx((dirfd), (pathname), (flags), (mask), (statxbuf))
#define shm_open(name, oflag, mode) nanai_android_shm_open((name), (oflag), (mode))

#endif // ANDROID
#endif // NANAI_ANDROID_COMPAT_H
