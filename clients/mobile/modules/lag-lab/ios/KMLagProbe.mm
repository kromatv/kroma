#import "KMLagProbe.h"

#import <mach/mach.h>
#import <pthread.h>

#include <hermes/hermes.h>
#include <jsi/jsi.h>

using facebook::hermes::IHermesRootAPI;
using facebook::hermes::makeHermesRootAPI;

static IHermesRootAPI *hermesRoot() {
  return facebook::jsi::castInterface<IHermesRootAPI>(makeHermesRootAPI());
}

static double milliseconds(time_value_t value) {
  return value.seconds * 1000.0 + value.microseconds / 1000.0;
}

@implementation KMLagProbe

+ (void)startProfile:(double)hertz {
  hermesRoot()->enableSamplingProfiler(hertz);
}

+ (void)stopProfile:(NSString *)path {
  hermesRoot()->disableSamplingProfiler();
  hermesRoot()->dumpSampledTraceToFile(std::string(path.UTF8String));
}

+ (NSDictionary<NSString *, NSNumber *> *)threadMilliseconds {
  NSMutableDictionary<NSString *, NSNumber *> *times = [NSMutableDictionary dictionary];
  thread_act_array_t threads;
  mach_msg_type_number_t count = 0;
  if (task_threads(mach_task_self(), &threads, &count) != KERN_SUCCESS) {
    return times;
  }
  for (mach_msg_type_number_t at = 0; at < count; at++) {
    thread_basic_info_data_t info;
    mach_msg_type_number_t size = THREAD_BASIC_INFO_COUNT;
    if (thread_info(threads[at], THREAD_BASIC_INFO, (thread_info_t)&info, &size) == KERN_SUCCESS) {
      char name[128] = {0};
      pthread_t thread = pthread_from_mach_thread_np(threads[at]);
      if (thread) {
        pthread_getname_np(thread, name, sizeof(name));
      }
      NSString *key = at == 0 ? @"main" : [NSString stringWithUTF8String:name] ?: @"";
      if (key.length == 0) {
        key = @"other";
      }
      double spent = milliseconds(info.user_time) + milliseconds(info.system_time);
      times[key] = @(times[key].doubleValue + spent);
    }
    mach_port_deallocate(mach_task_self(), threads[at]);
  }
  vm_deallocate(mach_task_self(), (vm_address_t)threads, count * sizeof(thread_t));
  return times;
}

+ (double)footprintMegabytes {
  task_vm_info_data_t info;
  mach_msg_type_number_t size = TASK_VM_INFO_COUNT;
  if (task_info(mach_task_self(), TASK_VM_INFO, (task_info_t)&info, &size) != KERN_SUCCESS) {
    return 0;
  }
  return (double)info.phys_footprint / 1048576.0;
}

@end
