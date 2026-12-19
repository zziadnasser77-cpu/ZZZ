import logging

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(bind=True, name="documents_ai.run_extraction_job")
def run_extraction_job_task(self, job_id, user_id=None):
    """Background catalog/document extraction (see services.run_extraction_job)."""
    from apps.documents_ai.models import ExtractionJob
    from apps.documents_ai.services import run_extraction_job

    try:
        job = run_extraction_job(job_id, user_id=user_id)
        return {"job_number": job.job_number, "status": job.status}
    except Exception as exc:
        logger.exception("Extraction job %s failed", job_id)
        ExtractionJob.objects.filter(pk=job_id).update(
            status=ExtractionJob.Status.FAILED,
            error_message=f"فشل الاستخراج في العامل الخلفي: {exc}",
        )
        raise
